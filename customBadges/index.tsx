/*
 * Vencord, a Discord client mod
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addProfileBadge, BadgePosition, BadgeUserArgs, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import { Switch } from "@components/Switch";
import definePlugin, { OptionType } from "@utils/types";
import { UserStore } from "@webpack/common";

const icon = (hash: string) => `https://cdn.discordapp.com/badge-icons/${hash}.png`;

// Discord's own badges, in the order Discord shows them on a profile.
const TOGGLE_BADGES = {
    staff: { name: "Discord Staff", hash: "5e74e9b61934fc1f67c65515d1f7e60d", link: "https://discord.com/company" },
    partner: { name: "Partnered Server Owner", hash: "3f9748e53446a137a052f3454e2de41e", link: "https://discord.com/partners" },
    moderator: { name: "Moderator Programs Alumni", hash: "fee1624003e2fee35cb398e125dc479b", link: "https://discord.com/safety" },
    hypesquadEvents: { name: "HypeSquad Events", hash: "bf01d1073931f921909045f3a39fd264", link: "https://discord.com/hypesquad" },
} as const;

const TOGGLE_BADGES_2 = {
    bugHunter1: { name: "Discord Bug Hunter", hash: "2717692c7dca7289b35297368a940dd0", link: "https://support.discord.com/hc/en-us/articles/360046057772" },
    bugHunter2: { name: "Discord Bug Hunter (Gold)", hash: "848f79194d4be5ff5f81505cbd0ce1e6", link: "https://support.discord.com/hc/en-us/articles/360046057772" },
    activeDeveloper: { name: "Active Developer", hash: "6bdc42827a38498929a4920da12695d9", link: "https://support-dev.discord.com/hc/en-us/articles/10113997751447" },
    verifiedBotDev: { name: "Early Verified Bot Developer", hash: "6df5892e0f35b051f8b61eace34f4967" },
    earlySupporter: { name: "Early Supporter", hash: "7060786766c9c840eb3019e725d2b358", link: "https://discord.com/settings/premium" },
    nitro: { name: "Subscriber since Dec 1, 2016", hash: "2ba85e8026a8614b640c2837bcdfe21b", link: "https://discord.com/settings/premium" },
} as const;

const TOGGLE_BADGES_3 = {
    legacyUsername: { name: "Originally known as user#0001", hash: "6de6d34650760ba5551a79732e98ed60" },
    quest: { name: "Completed a Quest", hash: "7d9ae358c8c5e118768335dbe68b4fb8", link: "https://discord.com/discovery/quests" },
    supportsCommands: { name: "Supports Commands", hash: "6f9e37f9029ff57aef81db857890005e" },
    usesAutomod: { name: "Uses AutoMod", hash: "f2459b691ac7453ed6039bbcfaccbfcd" },
} as const;

const HOUSES = {
    bravery: { name: "HypeSquad Bravery", hash: "8a88d63823d8a71cd5e390baa45efa02" },
    brilliance: { name: "HypeSquad Brilliance", hash: "011940fd013da3f7fb926e4a1cd2e618" },
    balance: { name: "HypeSquad Balance", hash: "3aa41de486fa12454c3761e8e223442e" },
} as const;

const BOOSTS = {
    1: "51040c70d4f20a921ad6674ff86fc95c",
    2: "0e4080d1d333bc7ad29ef6528b6f2fb7",
    3: "72bed924410c304dbe3d00a6e593ff59",
    6: "df199d2050d3ed4ebf84d64ae83989f8",
    9: "996b3e870e8a22ce519b3a50e6bdd52f",
    12: "991c9f39ee33d7537d9f408c3e53141e",
    15: "cb3ae83c15e970e8f3d410bc62cb8b99",
    18: "7142225d31238f6387d9f09efaa02759",
    24: "ec92202290b48d0879b7413d2dde3bab",
} as const;

type BadgeDef = { name: string; hash: string; link?: string; };

const toggles = (defs: Record<string, BadgeDef>) => Object.fromEntries(
    Object.entries(defs).map(([key, b]) => [key, {
        type: OptionType.BOOLEAN as const,
        description: `Show "${b.name}" badge`,
        default: false,
        hidden: true,
    }])
) as Record<string, { type: OptionType.BOOLEAN; description: string; default: boolean; hidden: true; }>;

const settings = definePluginSettings({
    users: {
        type: OptionType.STRING,
        description: "Who gets the badges: user IDs separated by commas. Leave empty for only yourself.",
        default: "",
    },
    position: {
        type: OptionType.SELECT,
        description: "Where to put the badges",
        options: [
            { label: "Before real badges", value: BadgePosition.START, default: true },
            { label: "After real badges", value: BadgePosition.END },
        ],
    },
    picker: {
        type: OptionType.COMPONENT,
        component: () => <BadgePicker />,
    },
    ...toggles(TOGGLE_BADGES),
    hypesquadHouse: {
        hidden: true,
        type: OptionType.SELECT,
        description: "HypeSquad house badge",
        options: [
            { label: "None", value: "none", default: true },
            ...Object.entries(HOUSES).map(([value, h]) => ({ label: h.name, value })),
        ],
    },
    ...toggles(TOGGLE_BADGES_2),
    boostLevel: {
        hidden: true,
        type: OptionType.SELECT,
        description: "Server boosting badge",
        options: [
            { label: "None", value: 0, default: true },
            ...Object.keys(BOOSTS).map(m => ({ label: `${m} month${m === "1" ? "" : "s"}`, value: Number(m) })),
        ],
    },
    ...toggles(TOGGLE_BADGES_3),
    customBadges: {
        type: OptionType.STRING,
        description: "Image badges, one per line or separated by ';' — format: imageURL | tooltip | optional link",
        default: "",
        multiline: true,
    },
});

const rowStyle = (active: boolean): React.CSSProperties => ({
    display: "flex", alignItems: "center", gap: 10, padding: "6px 10px", borderRadius: 8, cursor: "pointer",
    background: active ? "var(--background-modifier-selected)" : "transparent",
    border: `1px solid ${active ? "var(--brand-500)" : "var(--background-modifier-accent)"}`,
    color: "var(--text-normal)",
});
const iconStyle: React.CSSProperties = { width: 24, height: 24, objectFit: "contain", flexShrink: 0 };
const heading: React.CSSProperties = { color: "var(--header-primary)", fontWeight: 600, margin: "14px 0 6px", fontSize: 14 };
const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 6 };

function ToggleRow({ k, b }: { k: string; b: BadgeDef; }) {
    const s = settings.use([k as any]) as Record<string, any>;
    const on = !!s[k];
    const set = (v: boolean) => { (settings.store as any)[k] = v; };
    return (
        <div style={rowStyle(on)} onClick={() => set(!on)}>
            <img src={icon(b.hash)} style={iconStyle} />
            <span style={{ flex: 1 }}>{b.name}</span>
            <div onClick={e => e.stopPropagation()}><Switch checked={on} onChange={set} /></div>
        </div>
    );
}

function PickRow({ selected, src, label, onClick }: { selected: boolean; src?: string; label: string; onClick(): void; }) {
    return (
        <div style={rowStyle(selected)} onClick={onClick}>
            {src ? <img src={src} style={iconStyle} /> : <div style={iconStyle} />}
            <span style={{ flex: 1 }}>{label}</span>
            {selected && <span style={{ color: "var(--brand-500)" }}>✓</span>}
        </div>
    );
}

function BadgePicker() {
    const { hypesquadHouse, boostLevel, customBadges } = settings.use(["hypesquadHouse", "boostLevel", "customBadges"]);
    const store = settings.store as any;
    const toggleGroup = (defs: Record<string, BadgeDef>) =>
        Object.entries(defs).map(([k, b]) => <ToggleRow key={k} k={k} b={b} />);
    const custom = parseCustom(customBadges ?? "");

    return (
        <div>
            <div style={heading}>Badges</div>
            <div style={grid}>
                {toggleGroup(TOGGLE_BADGES)}
                {toggleGroup(TOGGLE_BADGES_2)}
                {toggleGroup(TOGGLE_BADGES_3)}
            </div>

            <div style={heading}>HypeSquad house</div>
            <div style={grid}>
                <PickRow selected={hypesquadHouse === "none"} label="None" onClick={() => store.hypesquadHouse = "none"} />
                {Object.entries(HOUSES).map(([k, h]) => (
                    <PickRow key={k} selected={hypesquadHouse === k} src={icon(h.hash)} label={h.name} onClick={() => store.hypesquadHouse = k} />
                ))}
            </div>

            <div style={heading}>Server boost</div>
            <div style={grid}>
                <PickRow selected={!boostLevel} label="None" onClick={() => store.boostLevel = 0} />
                {Object.entries(BOOSTS).map(([m, hash]) => (
                    <PickRow key={m} selected={boostLevel === Number(m)} src={icon(hash)} label={`${m} month${m === "1" ? "" : "s"}`} onClick={() => store.boostLevel = Number(m)} />
                ))}
            </div>

            {custom.length > 0 && <>
                <div style={heading}>Your image badges (preview)</div>
                <div style={grid}>
                    {custom.map((b, i) => <PickRow key={i} selected={true} src={b.iconSrc} label={b.description!} onClick={() => { }} />)}
                </div>
            </>}
        </div>
    );
}

function targetIds(): string[] {
    const ids = settings.store.users.split(",").map(s => s.trim()).filter(Boolean);
    if (ids.length) return ids;
    const me = UserStore.getCurrentUser()?.id;
    return me ? [me] : [];
}

const make = (iconSrc: string, description: string, link?: string): ProfileBadge => ({
    id: `custom-badge-${description}`,
    description,
    iconSrc,
    link,
    props: { style: { borderRadius: "50%", transform: "scale(0.9)" } },
});

function parseCustom(raw: string): ProfileBadge[] {
    return raw.split(/[\n;]/).map(l => l.trim()).filter(Boolean).flatMap(line => {
        const [url, tooltip, link] = line.split("|").map(p => p.trim());
        if (!/^(https?:|data:image\/)/.test(url ?? "")) return [];
        return [make(url, tooltip || "Custom badge", link || undefined)];
    });
}

function collectBadges(): ProfileBadge[] {
    const s = settings.store as Record<string, any>;
    const out: ProfileBadge[] = [];
    const addAll = (defs: Record<string, BadgeDef>) => {
        for (const [key, b] of Object.entries(defs))
            if (s[key]) out.push(make(icon(b.hash), b.name, b.link));
    };

    addAll(TOGGLE_BADGES);
    const house = HOUSES[s.hypesquadHouse as keyof typeof HOUSES];
    if (house) out.push(make(icon(house.hash), house.name, "https://discord.com/settings/hypesquad-online"));
    addAll(TOGGLE_BADGES_2);
    const boost = BOOSTS[s.boostLevel as keyof typeof BOOSTS];
    if (boost) out.push(make(icon(boost), "Server boosting since Dec 1, 2016", "https://discord.com/settings/premium"));
    addAll(TOGGLE_BADGES_3);
    out.push(...parseCustom(s.customBadges ?? ""));
    return out;
}

const badge: ProfileBadge = {
    id: "custom-badges-root",
    get position() { return settings.store.position; },
    shouldShow: ({ userId }: BadgeUserArgs) => targetIds().includes(userId),
    getBadges: () => collectBadges(),
};

export default definePlugin({
    name: "CustomBadges",
    description: "Show any Discord badge (staff, partner, moderator, HypeSquad, boost…) or your own image badges. Only you can see them.",
    authors: [{ name: "tommfr38", id: 936649721055948850n }],
    settings,

    start() {
        addProfileBadge(badge);
    },

    stop() {
        removeProfileBadge(badge);
    },
});
