import React, { useMemo } from "react";
import { Link } from "@inertiajs/react";

const getInitials = (name) => {
    const parts = String(name || "U")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "U";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export function RoundAvatar({
    src,
    name,
    sizeClass = "w-10 h-10 text-sm",
    alt,
}) {
    if (src) {
        return (
            <img
                src={src}
                alt={alt || `Foto profil ${name || "Pengguna"}`}
                width="96"
                height="96"
                className={`${sizeClass} rounded-full object-cover border border-outline bg-surface-container shrink-0`}
            />
        );
    }

    return (
        <span
            aria-hidden="true"
            className={`${sizeClass} rounded-full bg-primary text-on-primary font-headline font-semibold inline-flex items-center justify-center border border-primary/20 shrink-0 select-none`}
        >
            {getInitials(name)}
        </span>
    );
}

export default function UserAvatarMenu({ user }) {
    const roleLabel = useMemo(() => {
        if (user?.role === "mitra") return "Mitra Rental";
        if (user?.role === "admin") return "Admin";
        return "Penyewa";
    }, [user?.role]);

    if (!user) {
        return null;
    }

    return (
        <Link
            href="/profile"
            prefetch
            aria-label={`Pengaturan Profil ${user.name}`}
            className="inline-flex items-center gap-2.5 pl-1.5 pr-2 sm:pr-3.5 py-1.5 rounded-full border border-outline bg-surface-card hover:bg-surface-container transition-colors"
        >
            <RoundAvatar
                src={user.avatar_url}
                name={user.name}
                sizeClass="w-9 h-9 text-xs"
            />
            <span className="hidden sm:flex flex-col items-start leading-tight text-left">
                <span className="font-headline text-label-md font-semibold text-on-surface max-w-[130px] truncate">
                    {user.name}
                </span>
                <span className="text-[11px] text-on-surface-muted">
                    {roleLabel}
                </span>
            </span>
        </Link>
    );
}
