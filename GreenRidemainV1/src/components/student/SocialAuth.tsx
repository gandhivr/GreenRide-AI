import { Button } from "@/components/ui/button";
import { GraduationCap } from "lucide-react";

export function SocialAuth({ label = "Continue" }: { label?: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Button type="button" variant="outline" className="h-11 gap-2 rounded-2xl">
        <GoogleGlyph /> {label} with Google
      </Button>
      <Button type="button" variant="outline" className="h-11 gap-2 rounded-2xl">
        <GraduationCap className="h-4 w-4 text-primary" /> Campus SSO
      </Button>
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.7 2.4 30.2 0 24 0 14.6 0 6.4 5.4 2.5 13.2l7.9 6.1C12.3 13.6 17.7 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.5 3-2.2 5.5-4.7 7.2l7.3 5.6c4.3-4 6.7-9.9 6.7-17.3z"/>
      <path fill="#FBBC05" d="M10.4 28.7a14.5 14.5 0 0 1 0-9.3l-7.9-6.1a24 24 0 0 0 0 21.5l7.9-6.1z"/>
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.6c-2 1.4-4.6 2.2-8.6 2.2-6.3 0-11.7-4.1-13.6-9.8l-7.9 6.1C6.4 42.6 14.6 48 24 48z"/>
    </svg>
  );
}