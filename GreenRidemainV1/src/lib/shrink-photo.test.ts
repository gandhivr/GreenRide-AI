import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { jpgName, needsShrinking, shrinkPhoto, shrunkSize } from "./shrink-photo.ts";

const KB = 1024;

function photo(bytes: number, name = "IMG_1.png", type = "image/png"): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

/** A stand-in for the browser: one image of the given size and a canvas that returns `outBytes`. */
function fakeBrowser(opts: {
  width: number;
  height: number;
  outBytes?: number;
  load?: "ok" | "error" | "never";
}) {
  const log = { steps: [] as string[], made: 0, freed: 0, canvas: { width: 0, height: 0 } };
  const context = {
    fillStyle: "",
    fillRect: () => log.steps.push(`fill ${context.fillStyle}`),
    drawImage: (_img: unknown, _x: number, _y: number, w: number, h: number) =>
      log.steps.push(`draw ${w}x${h}`),
  };
  const canvas = Object.assign(log.canvas, {
    getContext: () => context,
    toBlob: (done: (b: Blob | null) => void, type: string, quality: number) => {
      log.steps.push(`encode ${type} ${quality}`);
      done(
        opts.outBytes === undefined ? null : new Blob([new Uint8Array(opts.outBytes)], { type }),
      );
    },
  });
  const img = {
    naturalWidth: opts.width,
    naturalHeight: opts.height,
    onload: null as null | (() => void),
    onerror: null as null | (() => void),
    removeAttribute: () => {},
    set src(_url: string) {
      if (opts.load === "never") return;
      queueMicrotask(() => (opts.load === "error" ? img.onerror?.() : img.onload?.()));
    },
  };
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => (tag === "img" ? img : canvas),
  };
  mock.method(URL, "createObjectURL", () => {
    log.made += 1;
    return "blob:test";
  });
  mock.method(URL, "revokeObjectURL", () => {
    log.freed += 1;
  });
  return log;
}

afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
  mock.restoreAll();
  mock.timers.reset();
});

test("only heavy or very large photos are shrunk", () => {
  assert.equal(needsShrinking(300 * KB, 1600, 1200), false);
  assert.equal(needsShrinking(700 * KB, 2000, 2000), false);
  assert.equal(needsShrinking(701 * KB, 1600, 1200), true);
  assert.equal(needsShrinking(300 * KB, 2001, 1200), true);
  assert.equal(needsShrinking(300 * KB, 1200, 2001), true);
  assert.equal(needsShrinking(5000 * KB, 0, 0), false); // no readable size
});

test("the longest side becomes 2000 px, the shape is kept and nothing is enlarged", () => {
  assert.deepEqual(shrunkSize(8160, 6120), { width: 2000, height: 1500 }); // 50 megapixels
  assert.deepEqual(shrunkSize(3000, 4000), { width: 1500, height: 2000 });
  assert.deepEqual(shrunkSize(1600, 1200), { width: 1600, height: 1200 });
  assert.deepEqual(shrunkSize(9000, 2), { width: 2000, height: 1 });
});

test("the new name ends in .jpg", () => {
  assert.equal(jpgName("IMG_1.HEIC"), "IMG_1.jpg");
  assert.equal(jpgName("my.card.png"), "my.card.jpg");
  assert.equal(jpgName("image"), "image.jpg");
  assert.equal(jpgName(".png"), "photo.jpg");
});

test("without a browser page the same file comes back", async () => {
  const file = photo(900 * KB);
  assert.equal(await shrinkPhoto(file), file);
});

test("a big photo becomes a smaller JPEG on a white background, and memory is freed", async () => {
  const log = fakeBrowser({ width: 8160, height: 6120, outBytes: 400 * KB });
  const out = await shrinkPhoto(photo(5000 * KB));
  assert.equal(out.name, "IMG_1.jpg");
  assert.equal(out.type, "image/jpeg");
  assert.equal(out.size, 400 * KB);
  assert.deepEqual(log.steps, ["fill #fff", "draw 2000x1500", "encode image/jpeg 0.88"]);
  assert.deepEqual([log.made, log.freed], [1, 1]);
  assert.deepEqual([log.canvas.width, log.canvas.height], [0, 0]);
});

test("a small photo and a file that is not an image are left alone", async () => {
  const log = fakeBrowser({ width: 1200, height: 800, outBytes: 1 });
  const small = photo(200 * KB);
  const pdf = photo(5000 * KB, "card.pdf", "application/pdf");
  assert.equal(await shrinkPhoto(small), small);
  assert.equal(await shrinkPhoto(pdf), pdf);
  assert.deepEqual(log.steps, []);
  assert.deepEqual([log.made, log.freed], [1, 1]); // the PDF was never opened
});

test("the original is kept when the result is not smaller or the photo cannot be read", async () => {
  const file = photo(900 * KB);
  for (const opts of [
    { width: 3000, height: 2000, outBytes: 900 * KB },
    { width: 3000, height: 2000 }, // the canvas gives nothing back
    { width: 3000, height: 2000, load: "error" as const },
  ]) {
    const log = fakeBrowser(opts);
    assert.equal(await shrinkPhoto(file), file);
    assert.equal(log.freed, 1);
    mock.restoreAll();
  }
});

test("the original is kept after 8 seconds", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const log = fakeBrowser({ width: 3000, height: 2000, load: "never" });
  const file = photo(900 * KB);
  const result = shrinkPhoto(file);
  mock.timers.tick(8000);
  assert.equal(await result, file);
  assert.equal(log.freed, 1);
});
