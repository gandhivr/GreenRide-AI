import json
import os
from collections import defaultdict

# Dynamically resolve root path
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "../../.."))

GRAPH_JSON_PATH = os.path.join(PROJECT_ROOT, "graphify-out", "graph.json")
OUTPUT_HTML_PATH = os.path.join(PROJECT_ROOT, "graphify-out", "graph_3d.html")

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GreenRide-AI — 3D Knowledge Constellation</title>
  <!-- ThreeJS, SpriteText & 3D Force Graph -->
  <script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
  <script src="https://unpkg.com/three-spritetext@1.8.2/dist/three-spritetext.min.js"></script>
  <script src="https://unpkg.com/3d-force-graph@1.73.4/dist/3d-force-graph.min.js"></script>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      margin: 0;
      background: radial-gradient(circle at center, #0f172a 0%, #020617 100%);
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      overflow: hidden;
      width: 100vw;
      height: 100vh;
    }
    #3d-graph {
      width: 100vw;
      height: 100vh;
      position: absolute;
      top: 0;
      left: 0;
    }

    /* Futuristic Floating Glass UI */
    .glass-panel {
      background: rgba(15, 23, 42, 0.78);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 14px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }

    /* Top Left Header & Quick Controls */
    #top-bar {
      position: absolute;
      top: 16px;
      left: 16px;
      z-index: 20;
      padding: 12px 20px;
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-logo {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 14px #10b981;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.3px;
      color: #ffffff;
    }
    .badge {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #34d399;
    }

    /* Action Buttons */
    .btn {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: #f1f5f9;
      font-size: 12px;
      font-weight: 500;
      padding: 6px 12px;
      border-radius: 8px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.2s ease;
    }
    .btn:hover {
      background: rgba(255, 255, 255, 0.16);
      border-color: rgba(255, 255, 255, 0.25);
      transform: translateY(-1px);
    }
    .btn.active {
      background: #10b981;
      border-color: #10b981;
      color: #022c22;
      font-weight: 600;
    }

    /* Floating Right Sidebar */
    #sidebar {
      position: absolute;
      top: 16px;
      right: 16px;
      bottom: 16px;
      width: 350px;
      z-index: 20;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .sidebar-header {
      padding: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    #search {
      width: 100%;
      background: rgba(2, 6, 23, 0.6);
      border: 1px solid rgba(255, 255, 255, 0.15);
      color: #f8fafc;
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 13px;
      outline: none;
      transition: border-color 0.2s;
    }
    #search:focus {
      border-color: #10b981;
      box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
    }
    #search-results {
      max-height: 160px;
      overflow-y: auto;
      margin-top: 8px;
      display: none;
    }
    .search-item {
      padding: 6px 10px;
      cursor: pointer;
      font-size: 12px;
      border-radius: 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: background 0.15s;
    }
    .search-item:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    /* Node Details Panel */
    #info-panel {
      padding: 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      max-height: 290px;
      overflow-y: auto;
    }
    .panel-title {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #94a3b8;
      margin-bottom: 10px;
      font-weight: 700;
    }
    #node-title {
      font-size: 16px;
      font-weight: 700;
      color: #ffffff;
      word-break: break-all;
      margin-bottom: 6px;
    }
    .node-meta {
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.6;
    }
    .node-meta b {
      color: #e2e8f0;
    }
    .neighbor-pill {
      display: inline-block;
      padding: 2px 8px;
      margin: 2px;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 4px;
      font-size: 11px;
      color: #cbd5e1;
      cursor: pointer;
    }
    .neighbor-pill:hover {
      background: rgba(16, 185, 129, 0.25);
      color: #34d399;
    }

    /* Communities Legend */
    #legend-panel {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
    }
    .community-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
      color: #cbd5e1;
      transition: background 0.15s;
    }
    .community-item:hover {
      background: rgba(255, 255, 255, 0.06);
    }
    .comm-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .comm-name {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Bottom Stats Bar */
    #stats-bar {
      position: absolute;
      bottom: 16px;
      left: 16px;
      padding: 8px 16px;
      font-size: 11px;
      color: #94a3b8;
      z-index: 20;
      display: flex;
      gap: 16px;
    }
    #stats-bar span {
      color: #f1f5f9;
      font-weight: 600;
    }

    /* Instructions floating hint */
    #hint-bar {
      position: absolute;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      padding: 8px 18px;
      font-size: 11px;
      color: #cbd5e1;
      z-index: 10;
      pointer-events: none;
      display: flex;
      gap: 14px;
    }
  </style>
</head>
<body>
  <div id="3d-graph"></div>

  <!-- Top Bar -->
  <div id="top-bar" class="glass-panel">
    <div class="brand">
      <div class="brand-logo"></div>
      <div class="brand-title">GreenRide.AI 3D Knowledge Graph</div>
      <span class="badge">Three.js WebGL</span>
    </div>

    <button id="btn-rotate" class="btn active" onclick="toggleAutoRotate()">
      <span>🔄</span> Auto-Rotate
    </button>
    <button id="btn-labels" class="btn active" onclick="toggleLabels()">
      <span>🏷️</span> Show 3D Labels
    </button>
    <button id="btn-reset" class="btn" onclick="resetCamera()">
      <span>🎯</span> Center View
    </button>
  </div>

  <!-- Hint Bar -->
  <div id="hint-bar" class="glass-panel">
    <span>🖱️ <b>Left Click:</b> Rotate</span>
    <span>🖱️ <b>Right Click:</b> Pan</span>
    <span>🔍 <b>Scroll:</b> Zoom</span>
    <span>✨ <b>Click Node:</b> Fly To & Inspect</span>
  </div>

  <!-- Stats Bar -->
  <div id="stats-bar" class="glass-panel">
    <div>Nodes: <span>__NODES_COUNT__</span></div>
    <div>Edges: <span>__LINKS_COUNT__</span></div>
    <div>Communities: <span>__COMMUNITIES_COUNT__</span></div>
  </div>

  <!-- Sidebar -->
  <div id="sidebar" class="glass-panel">
    <div class="sidebar-header">
      <input type="text" id="search" placeholder="Search functions, classes, models…" autocomplete="off" />
      <div id="search-results"></div>
    </div>

    <div id="info-panel">
      <div class="panel-title">Node Inspector</div>
      <div id="node-info-content">
        <div style="color: #64748b; font-style: italic; font-size: 13px;">Click on any sphere to inspect its architecture and connections.</div>
      </div>
    </div>

    <div id="legend-panel">
      <div class="panel-title">Architectural Clusters</div>
      <div id="communities-container"></div>
    </div>
  </div>

  <script>
    const gData = __GRAPH_DATA__;
    const communities = __COMMUNITIES__;

    let showLabels = true;
    let autoRotate = true;
    const highlightNodes = new Set();
    const highlightLinks = new Set();
    let hoverNode = null;

    // Fast neighbor lookup
    const neighborMap = new Map();
    gData.links.forEach(link => {
      const s = typeof link.source === 'object' ? link.source.id : link.source;
      const t = typeof link.target === 'object' ? link.target.id : link.target;
      if (!neighborMap.has(s)) neighborMap.set(s, new Set());
      if (!neighborMap.has(t)) neighborMap.set(t, new Set());
      neighborMap.get(s).add(t);
      neighborMap.get(t).add(s);
    });

    const elem = document.getElementById('3d-graph');

    const Graph = ForceGraph3D()(elem)
      .graphData(gData)
      .backgroundColor('#020617')
      .nodeRelSize(4.5)
      .nodeVal(node => node.val)
      .nodeColor(node => {
        if (highlightNodes.size > 0) {
          return highlightNodes.has(node.id) ? node.color : 'rgba(255,255,255,0.06)';
        }
        return node.color;
      })
      .nodeLabel(node => `
        <div style="background: rgba(15,23,42,0.9); border: 1px solid rgba(255,255,255,0.2); border-radius: 8px; padding: 8px 12px; font-family: sans-serif;">
          <div style="font-weight: 700; color: #fff; font-size: 14px;">${node.name}</div>
          <div style="color: #94a3b8; font-size: 11px; margin-top: 4px;">📂 ${node.file || 'Code Symbol'}</div>
          <div style="color: #38bdf8; font-size: 11px;">🌐 Community: ${node.community_name}</div>
          <div style="color: #34d399; font-size: 11px;">⚡ Degree: ${node.degree} links</div>
        </div>
      `)
      .nodeThreeObject(node => {
        if (!showLabels && node.val < 14) return null;
        const sprite = new SpriteText(node.name);
        sprite.material.depthWrite = false;
        sprite.color = highlightNodes.size > 0 && !highlightNodes.has(node.id) ? 'rgba(255,255,255,0.2)' : '#f8fafc';
        sprite.textHeight = Math.max(3.2, Math.min(node.val * 0.4, 8));
        sprite.position.set(0, node.val * 0.6 + 4, 0);
        return sprite;
      })
      .nodeThreeObjectExtend(true)
      .linkWidth(link => highlightLinks.has(link) ? 2.5 : 0.6)
      .linkColor(link => highlightLinks.has(link) ? '#38bdf8' : 'rgba(255,255,255,0.12)')
      .linkDirectionalParticles(link => highlightLinks.has(link) ? 4 : 1)
      .linkDirectionalParticleWidth(link => highlightLinks.has(link) ? 2.5 : 1)
      .linkDirectionalParticleSpeed(0.005)
      .onNodeClick(node => {
        selectNode(node);
      })
      .onNodeHover(node => {
        elem.style.cursor = node ? 'pointer' : 'default';
        if ((!node && !highlightNodes.size) || (node && hoverNode === node)) return;
        hoverNode = node || null;
      });

    Graph.d3Force('charge').strength(-110);
    Graph.d3Force('link').distance(42);

    // Camera Auto-Rotation
    let angle = 0;
    const distance = 1300;

    function rotateCamera() {
      if (autoRotate) {
        angle += 0.0018;
        Graph.cameraPosition({
          x: distance * Math.sin(angle),
          z: distance * Math.cos(angle)
        });
      }
      requestAnimationFrame(rotateCamera);
    }
    rotateCamera();

    function toggleAutoRotate() {
      autoRotate = !autoRotate;
      document.getElementById('btn-rotate').classList.toggle('active', autoRotate);
    }

    function toggleLabels() {
      showLabels = !showLabels;
      document.getElementById('btn-labels').classList.toggle('active', showLabels);
      Graph.nodeThreeObject(Graph.nodeThreeObject());
    }

    function resetCamera() {
      autoRotate = false;
      document.getElementById('btn-rotate').classList.remove('active');
      Graph.cameraPosition({ x: 0, y: 0, z: 1300 }, { x: 0, y: 0, z: 0 }, 1500);
    }

    function selectNode(node) {
      autoRotate = false;
      document.getElementById('btn-rotate').classList.remove('active');

      highlightNodes.clear();
      highlightLinks.clear();

      if (node) {
        highlightNodes.add(node.id);
        const neighbors = neighborMap.get(node.id) || new Set();
        neighbors.forEach(nid => highlightNodes.add(nid));

        gData.links.forEach(l => {
          const s = typeof l.source === 'object' ? l.source.id : l.source;
          const t = typeof l.target === 'object' ? l.target.id : l.target;
          if (s === node.id || t === node.id) {
            highlightLinks.add(l);
          }
        });

        // Smoothly fly camera to node
        const dist = 140;
        const distRatio = 1 + dist / Math.hypot(node.x, node.y, node.z);
        Graph.cameraPosition(
          { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
          node,
          1600
        );

        showNodeDetails(node);
      }

      Graph.nodeColor(Graph.nodeColor());
      Graph.linkWidth(Graph.linkWidth());
      Graph.linkColor(Graph.linkColor());
    }

    function showNodeDetails(node) {
      const neighbors = Array.from(neighborMap.get(node.id) || []);
      const neighborNodes = neighbors.map(id => gData.nodes.find(n => n.id === id)).filter(Boolean);

      const html = `
        <div id="node-title">${node.name}</div>
        <div class="node-meta">
          <div><b>Community:</b> <span style="color:${node.color}">${node.community_name}</span></div>
          <div><b>Source:</b> ${node.file || 'N/A'} ${node.loc ? '(' + node.loc + ')' : ''}</div>
          <div><b>Connections:</b> ${node.degree} edges</div>
          <div style="margin-top: 12px; margin-bottom: 6px; font-weight: 700; color: #e2e8f0; font-size: 11px; text-transform: uppercase;">
            Connected Neighbors (${neighborNodes.length}):
          </div>
          <div style="max-height: 130px; overflow-y: auto;">
            ${neighborNodes.slice(0, 30).map(n => `
              <span class="neighbor-pill" onclick='selectNodeById("${n.id}")'>${n.name}</span>
            `).join('')}
            ${neighborNodes.length > 30 ? `<span style="font-size:11px;color:#64748b;">+${neighborNodes.length - 30} more</span>` : ''}
          </div>
        </div>
      `;
      document.getElementById('node-info-content').innerHTML = html;
    }

    window.selectNodeById = function(nodeId) {
      const n = gData.nodes.find(node => node.id === nodeId);
      if (n) selectNode(n);
    };

    // Search bar functionality
    const searchInput = document.getElementById('search');
    const searchResults = document.getElementById('search-results');

    searchInput.addEventListener('input', () => {
      const q = searchInput.value.toLowerCase().trim();
      searchResults.innerHTML = '';
      if (!q) {
        searchResults.style.display = 'none';
        return;
      }
      const matches = gData.nodes
        .filter(n => n.name.toLowerCase().includes(q) || (n.file && n.file.toLowerCase().includes(q)))
        .slice(0, 15);

      if (!matches.length) {
        searchResults.style.display = 'none';
        return;
      }

      searchResults.style.display = 'block';
      matches.forEach(n => {
        const d = document.createElement('div');
        d.className = 'search-item';
        d.innerHTML = `<span style="color:${n.color}">●</span> <b>${n.name}</b> <span style="color:#64748b;font-size:10px;">${n.file ? n.file.split('/').pop() : ''}</span>`;
        d.onclick = () => {
          selectNode(n);
          searchResults.style.display = 'none';
          searchInput.value = n.name;
        };
        searchResults.appendChild(d);
      });
    });

    // Populate Community Legend
    const legendContainer = document.getElementById('communities-container');
    communities.slice(0, 45).forEach(c => {
      const el = document.createElement('div');
      el.className = 'community-item';
      el.innerHTML = `
        <div class="comm-dot" style="background:${c.color}"></div>
        <div class="comm-name">${c.name}</div>
      `;
      el.onclick = () => {
        const commNodes = gData.nodes.filter(n => n.group === c.id);
        if (commNodes.length) {
          selectNode(commNodes[0]);
        }
      };
      legendContainer.appendChild(el);
    });
  </script>
</body>
</html>"""

def build_3d_graph():
    print(f"Reading {GRAPH_JSON_PATH}...")
    with open(GRAPH_JSON_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    nodes = data.get("nodes", [])
    links = data.get("links", [])

    # Calculate degrees
    degree_map = defaultdict(int)
    for l in links:
        src = l.get("source")
        tgt = l.get("target")
        if isinstance(src, dict):
            src = src.get("id")
        if isinstance(tgt, dict):
            tgt = tgt.get("id")
        degree_map[src] += 1
        degree_map[tgt] += 1

    colors = [
        "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b",
        "#06b6d4", "#6366f1", "#14b8a6", "#f97316", "#a855f7",
        "#84cc16", "#ef4444", "#0284c7", "#d946ef", "#eab308",
        "#2dd4bf", "#38bdf8", "#818cf8", "#f43f5e", "#fb923c"
    ]

    processed_nodes = []
    communities_set = {}

    for n in nodes:
        nid = n["id"]
        comm = n.get("community", 0)
        comm_name = n.get("community_name", f"Community {comm}")
        deg = degree_map[nid]
        
        color = colors[comm % len(colors)]
        communities_set[comm] = {"id": comm, "name": comm_name, "color": color}

        processed_nodes.append({
            "id": nid,
            "name": n.get("label", nid),
            "group": comm,
            "community_name": comm_name,
            "val": max(2.5, min(deg * 0.85 + 2.5, 30)),
            "degree": deg,
            "file": n.get("source_file", ""),
            "loc": n.get("source_location", ""),
            "color": color
        })

    processed_links = []
    for l in links:
        src = l.get("source")
        tgt = l.get("target")
        if isinstance(src, dict):
            src = src.get("id")
        if isinstance(tgt, dict):
            tgt = tgt.get("id")
        
        processed_links.append({
            "source": src,
            "target": tgt,
            "relation": l.get("relation", "connected"),
            "confidence": l.get("confidence", "EXTRACTED")
        })

    graph_data = {
        "nodes": processed_nodes,
        "links": processed_links
    }

    communities_list = sorted(list(communities_set.values()), key=lambda x: x["id"])

    rendered_html = (
        HTML_TEMPLATE
        .replace("__GRAPH_DATA__", json.dumps(graph_data))
        .replace("__COMMUNITIES__", json.dumps(communities_list))
        .replace("__NODES_COUNT__", str(len(processed_nodes)))
        .replace("__LINKS_COUNT__", str(len(processed_links)))
        .replace("__COMMUNITIES_COUNT__", str(len(communities_list)))
    )

    with open(OUTPUT_HTML_PATH, "w", encoding="utf-8") as f:
        f.write(rendered_html)

    print(f"[SUCCESS] Created 3D Graph at {OUTPUT_HTML_PATH} (size: {os.path.getsize(OUTPUT_HTML_PATH)} bytes)")

if __name__ == "__main__":
    build_3d_graph()
