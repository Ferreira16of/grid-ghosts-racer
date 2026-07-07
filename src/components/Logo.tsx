import logoAsset from "@/assets/f1-draft-logo-new.png";

export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <img
      src={logoAsset}
      alt="F1 Draft"
      className={`${className} rounded-lg object-contain`}
      draggable={false}
    />
  );
}
