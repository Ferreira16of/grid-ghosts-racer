export function DriverAvatar({ url, name, size = 40, color }: { url?: string | null; name: string; size?: number; color?: string }) {
  const initials = name.split(" ").map(p => p[0]).slice(-2).join("").toUpperCase();
  return (
    <div
      className="rounded-full overflow-hidden flex items-center justify-center text-xs font-bold shrink-0"
      style={{ width: size, height: size, background: color ?? "#333", color: "#fff" }}
    >
      {url ? (
        <img
          src={url}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          className="object-cover w-full h-full"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
