import {ComingSoon} from '@/components/role/LiveDataPages';
import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/role/SectionPage";
import { AIMatchScore } from "@/components/ai/AIMatchScore";
import { SmartPickup } from "@/components/ai/SmartPickup";
import { DemandPrediction } from "@/components/ai/DemandPrediction";
import { FraudAlert } from "@/components/ai/FraudAlert";
import { TrustScoreCard } from "@/components/ai/TrustScoreCard";
import { WeatherCard } from "@/components/ai/WeatherCard";
import { Badge } from "@/components/ui/badge";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/student/_app/ai")({
  component: () => true ? <ComingSoon/> : (
    <SectionPage
      title="AI insights"
      subtitle="Personalized ride intelligence — trust, match, safety, weather and smart pickups."
      action={<Badge className="bg-brand-gradient text-white gap-1"><Sparkles className="h-3 w-3" /> Live · GreenRide AI</Badge>}
    >
      <TrustScoreCard score={96} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <AIMatchScore score={98} />
          <DemandPrediction />
        </div>
        <div className="space-y-6">
          <WeatherCard />
          <SmartPickup />
          <FraudAlert />
        </div>
      </div>
    </SectionPage>
  ),
});
