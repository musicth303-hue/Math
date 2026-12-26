import { SpotlightTour } from './SpotlightTour';

interface OnboardingModalProps {
  onComplete: () => void;
}

export function OnboardingModal({ onComplete }: OnboardingModalProps) {
  return <SpotlightTour onComplete={onComplete} />;
}
