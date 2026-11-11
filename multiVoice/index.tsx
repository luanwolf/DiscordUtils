/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import { isPluginEnabled, plugins } from "@api/PluginManager";
import { addServerListElement, removeServerListElement, ServerListRenderPosition } from "@api/ServerList";
import { definePluginSettings, migratePluginSettings } from "@api/Settings";
import { Button } from "@components/Button";
import ErrorBoundary from "@components/ErrorBoundary";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { ActiveJoinedThreadsStore, ChannelStore, FluxDispatcher, GuildChannelStore, GuildStore, IconUtils, Menu, ReactDOM, ReadStateStore, useEffect, UserGuildSettingsStore, useState } from "@webpack/common";
import type { MouseEventHandler, ReactNode } from "react";

const { selectVoiceChannel } = findByPropsLazy("selectVoiceChannel", "selectChannel");
const { updateGuildNotificationSettings } = findByPropsLazy("updateGuildNotificationSettings");
const logger = new Logger("DiscordUtils");
let warnedMissingFavorite = false;

migratePluginSettings("DiscordUtils", "MultiVoice");

type GuildMuteState = {
    muted: boolean;
    mute_config: { selected_time_window: number; end_time: string | null; } | null;
};
type GuildMuteSnapshot = Record<string, GuildMuteState & { appliedMuted: boolean; }>;

const settings = definePluginSettings({
    favoriteButton: {
        type: OptionType.BOOLEAN,
        description: "Mostrar favoritos de canais de voz",
        default: true,
    },
    readAllButton: {
        type: OptionType.BOOLEAN,
        description: "Mostrar o botão para marcar notificações de servidores como lidas",
        default: true,
    },
    muteAllButton: {
        type: OptionType.BOOLEAN,
        description: "Mostrar o botão para silenciar notificações dos servidores",
        default: true,
    },
    channels: {
        type: OptionType.CUSTOM,
        default: [] as string[],
    },
    muteExceptions: {
        type: OptionType.CUSTOM,
        default: [] as string[],
    },
    muteAllActive: {
        type: OptionType.CUSTOM,
        default: false,
    },
    muteSnapshot: {
        type: OptionType.CUSTOM,
        default: {} as GuildMuteSnapshot,
    },
});

const toggle = (id: string) => {
    const list = settings.store.channels;
    settings.store.channels = list.includes(id) ? list.filter(c => c !== id) : [...list, id];
};

const channelMenuPatch: NavContextMenuPatchCallback = (children, { channel }) => {
    if (!settings.store.favoriteButton) return;
    if (channel?.type !== 2 && channel?.type !== 13) return; // voz e palco
    const saved = settings.store.channels.includes(channel.id);
    const item = (
        <Menu.MenuItem
            id="vc-discordutils-favorite-toggle"
            label={saved ? "Remover dos favoritos de voz" : "Favoritar canal de voz"}
            action={() => toggle(channel.id)}
        />
    );
    const group = findGroupChildrenByChildId("favorite-channel", children);
    if (group) {
        const index = group.findIndex(child => child?.props?.id === "favorite-channel");
        group.splice(index, 1, item);
    } else {
        const readGroup = findGroupChildrenByChildId("mark-channel-read", children);
        const index = readGroup ? children.findIndex(child => child?.props?.children === readGroup) : -1;
        if (index >= 0) children.splice(index + 1, 0, <Menu.MenuGroup>{item}</Menu.MenuGroup>);
        else children.push(item);
        if (!warnedMissingFavorite) {
            logger.warn("Não foi possível identificar a opção nativa de favoritos no menu de voz.");
            warnedMissingFavorite = true;
        }
    }
};

function SidebarButton({ label, active = false, expanded, onClick, children }: {
    label: string;
    active?: boolean;
    expanded?: boolean;
    onClick: MouseEventHandler<HTMLButtonElement>;
    children: ReactNode;
}) {
    const [hovered, setHovered] = useState(false);

    return (
        <div style={{ display: "flex", justifyContent: "center", width: "100%", boxSizing: "border-box", paddingLeft: 8 }}>
            <button
                type="button"
                title={label}
                aria-label={label}
                aria-expanded={expanded}
                onClick={onClick}
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                style={{
                    width: 40, height: 40, flex: "0 0 40px", padding: 0, border: 0,
                    borderRadius: active || hovered ? 12 : 14, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    background: active || hovered ? "var(--brand-500, #5865f2)" : "var(--background-secondary, #222225)",
                    color: "var(--interactive-active, #fff)",
                    transition: "border-radius .15s, background-color .15s"
                }}
            >
                {children}
            </button>
        </div>
    );
}

function FavoritesButton() {
    const [pos, setPos] = useState<{ left: number; top: number; } | null>(null);
    const [hover, setHover] = useState<string | null>(null);
    const { channels, favoriteButton } = settings.use(["channels", "favoriteButton"]);

    useEffect(() => {
        if (!pos) return;
        const close = () => setPos(null);
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
        document.addEventListener("click", close);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("click", close);
            document.removeEventListener("keydown", onKey);
        };
    }, [pos]);

    if (!favoriteButton) return null;

    return (
        <>
            <SidebarButton
                label="Canais de voz favoritos"
                active={!!pos}
                expanded={!!pos}
                onClick={e => {
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    setPos(pos ? null : { left: r.right + 12, top: r.top });
                }}
            >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
            </SidebarButton>
            {pos && ReactDOM.createPortal(
                <div
                    onClick={e => e.stopPropagation()}
                    style={{
                        position: "fixed", left: pos.left, top: Math.min(pos.top, window.innerHeight - 340), zIndex: 10000,
                        width: 280, maxHeight: 320, overflowY: "auto", padding: 12, borderRadius: 16,
                        background: "#1e1f22", boxShadow: "0 8px 24px rgba(0,0,0,.5)", color: "#f2f3f5"
                    }}
                >
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", opacity: .7, margin: "0 4px 8px" }}>
                        Canais de voz favoritos
                    </div>
                    {channels.length === 0 && (
                        <div style={{ padding: 8, opacity: .7, fontSize: 14 }}>
                            Clique com o botão direito em um canal de voz e escolha "Favoritar canal de voz".
                        </div>
                    )}
                    {channels.map(id => {
                        const ch = ChannelStore.getChannel(id);
                        const guild = ch?.guild_id ? GuildStore.getGuild(ch.guild_id) : null;
                        const icon = guild?.icon && IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon, size: 64 });
                        return (
                            <div
                                key={id}
                                onClick={() => { selectVoiceChannel(id); setPos(null); }}
                                onMouseEnter={() => setHover(id)}
                                onMouseLeave={() => setHover(null)}
                                style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 10, cursor: "pointer", background: hover === id ? "#35373c" : "transparent" }}
                            >
                                {icon
                                    ? <img src={icon} width={36} height={36} style={{ borderRadius: 12 }} />
                                    : <div style={{ width: 36, height: 36, borderRadius: 12, background: "#2b2d31", display: "flex", alignItems: "center", justifyContent: "center" }}>{guild?.name?.[0] ?? "?"}</div>}
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>🔊 {ch?.name ?? id}</div>
                                    <div style={{ fontSize: 12, opacity: .7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{guild?.name ?? "Servidor desconhecido"}</div>
                                </div>
                                {hover === id && (
                                    <svg
                                        role="button" aria-label="Remover" width="20" height="20" viewBox="0 0 24 24" fill="#f23f42"
                                        style={{ flex: "0 0 20px" }}
                                        onClick={e => { e.stopPropagation(); toggle(id); }}
                                    >
                                        <path d="M9 3h6l1 2h4v2H4V5h4l1-2zM6 9h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 9z" />
                                    </svg>
                                )}
                            </div>
                        );
                    })}
                    {channels.length > 0 && (
                        <div
                            role="button"
                            onClick={() => { settings.store.channels = []; }}
                            onMouseEnter={e => (e.currentTarget.style.background = "#35373c")}
                            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                            style={{ marginTop: 8, padding: 8, borderRadius: 10, cursor: "pointer", textAlign: "center", fontSize: 14, fontWeight: 600, color: "#f23f42" }}
                        >
                            Redefinir favoritos
                        </div>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}

const Favorites = ErrorBoundary.wrap(FavoritesButton, { noop: true });

function markServerNotificationsRead() {
    const channels: Array<{ channelId: string; messageId: string | null; readStateType: number; }> = [];

    Object.values(GuildStore.getGuilds()).forEach(guild => {
        GuildChannelStore.getChannels(guild.id).SELECTABLE
            .concat(GuildChannelStore.getChannels(guild.id).VOCAL)
            .concat(
                Object.values(ActiveJoinedThreadsStore.getActiveJoinedThreadsForGuild(guild.id))
                    .flatMap(threadChannels => Object.values(threadChannels))
            )
            .forEach((c: { channel: { id: string; }; }) => {
                const { channel } = c;
                if (!ReadStateStore.hasUnread(channel.id)) return;
                channels.push({
                    channelId: channel.id,
                    messageId: ReadStateStore.lastMessageId(channel.id),
                    readStateType: 0,
                });
            });
    });

    FluxDispatcher.dispatch({ type: "BULK_ACK", context: "APP", channels });
}

function ReadAllButton() {
    const { readAllButton } = settings.use(["readAllButton"]);
    if (!readAllButton) return null;

    return (
        <SidebarButton label="Marcar notificações de servidores como lidas" onClick={markServerNotificationsRead}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M9 16.17 4.83 12 3.41 13.41 9 19l12-12-1.41-1.41z" />
            </svg>
        </SidebarButton>
    );
}

function getGuildMuteState(guildId: string): GuildMuteState {
    const state = UserGuildSettingsStore.getAllSettings().userGuildSettings[guildId];
    return { muted: state?.muted ?? false, mute_config: state?.mute_config ?? null };
}

function setGuildMuted(guildId: string, muted: boolean, mute_config?: GuildMuteState["mute_config"]) {
    updateGuildNotificationSettings(guildId, mute_config === undefined ? { muted } : { muted, mute_config });
}

function changeMuteException(guildId: string, enabled: boolean) {
    const exceptions = settings.store.muteExceptions;
    const nextExceptions = enabled
        ? [...exceptions, guildId]
        : exceptions.filter(id => id !== guildId);
    settings.store.muteExceptions = nextExceptions;

    if (!settings.store.muteAllActive) return;

    const snapshots = { ...settings.store.muteSnapshot };
    const current = getGuildMuteState(guildId);
    const previous = snapshots[guildId];
    const original = previous && current.muted === previous.appliedMuted
        ? { muted: previous.muted, mute_config: previous.mute_config }
        : current;
    const shouldMute = !enabled;

    if (current.muted !== shouldMute) setGuildMuted(guildId, shouldMute);
    if (original.muted === shouldMute) delete snapshots[guildId];
    else snapshots[guildId] = { ...original, appliedMuted: shouldMute };
    settings.store.muteSnapshot = snapshots;
}

function toggleMuteAll() {
    if (settings.store.muteAllActive) {
        const snapshots = settings.store.muteSnapshot;
        for (const [guildId, snapshot] of Object.entries(snapshots)) {
            if (getGuildMuteState(guildId).muted === snapshot.appliedMuted)
                setGuildMuted(guildId, snapshot.muted, snapshot.mute_config);
        }
        settings.store.muteSnapshot = {};
        settings.store.muteAllActive = false;
        return;
    }

    const exceptions = new Set(settings.store.muteExceptions);
    const snapshots: GuildMuteSnapshot = {};
    for (const guild of Object.values(GuildStore.getGuilds())) {
        const original = getGuildMuteState(guild.id);
        const shouldMute = !exceptions.has(guild.id);
        if (original.muted !== shouldMute)
            snapshots[guild.id] = { ...original, appliedMuted: shouldMute };
    }

    settings.store.muteSnapshot = snapshots;
    settings.store.muteAllActive = true;
    for (const [guildId, snapshot] of Object.entries(snapshots))
        setGuildMuted(guildId, snapshot.appliedMuted);
}

function MuteAllButton() {
    const [pos, setPos] = useState<{ left: number; top: number; } | null>(null);
    const [search, setSearch] = useState("");
    const { muteAllButton, muteAllActive, muteExceptions } = settings.use(["muteAllButton", "muteAllActive", "muteExceptions"]);

    useEffect(() => {
        if (!pos) return;
        const close = () => setPos(null);
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
        document.addEventListener("click", close);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("click", close);
            document.removeEventListener("keydown", onKey);
        };
    }, [pos]);

    if (!muteAllButton && !muteAllActive) return null;

    const guilds = Object.values(GuildStore.getGuilds())
        .filter(guild => guild.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name));

    return (
        <>
            <SidebarButton
                label={muteAllActive ? "Notificações silenciadas. Configurar exceções" : "Silenciar notificações de servidores"}
                active={muteAllActive || !!pos}
                expanded={!!pos}
                onClick={e => {
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    setPos(pos ? null : { left: r.right + 12, top: r.top });
                }}
            >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    {muteAllActive ? (
                        <path d="M2.81 2.81 1.39 4.22l4.03 4.03A5.97 5.97 0 0 0 6 11v5l-2 2v1h12.17l3.61 3.61 1.41-1.42L2.81 2.81ZM10 20a2 2 0 0 0 4 0h-4Zm8-4v-5a6 6 0 0 0-5-5.91V4a1 1 0 1 0-2 0v1.09c-.65.11-1.26.33-1.83.63L18 14.55V16Z" />
                    ) : (
                        <path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5a6 6 0 0 0-5-5.91V4a1 1 0 1 0-2 0v1.09A6 6 0 0 0 6 11v5l-2 2v1h16v-1l-2-2z" />
                    )}
                </svg>
            </SidebarButton>
            {pos && ReactDOM.createPortal(
                <div
                    onClick={e => e.stopPropagation()}
                    style={{ position: "fixed", left: pos.left, top: Math.max(8, Math.min(pos.top, window.innerHeight - 416)), zIndex: 10000, width: "min(300px, calc(100vw - 90px))", height: "min(400px, calc(100vh - 16px))", boxSizing: "border-box", display: "flex", flexDirection: "column", padding: 12, borderRadius: 12, background: "var(--background-floating, #1e1f22)", boxShadow: "0 8px 24px rgba(0,0,0,.5)", color: "var(--text-normal, #f2f3f5)" }}
                >
                    <div style={{ fontSize: 15, fontWeight: 700 }}>
                        Notificações dos servidores
                    </div>
                    <div style={{ margin: "6px 0 10px", color: "var(--text-muted, #b5bac1)", fontSize: 12 }}>
                        Selecione os servidores que não devem ser silenciados.
                    </div>
                    <input
                        type="search"
                        aria-label="Buscar servidores"
                        placeholder="Buscar servidor"
                        value={search}
                        onChange={e => setSearch(e.currentTarget.value)}
                        style={{ width: "100%", boxSizing: "border-box", padding: "8px 10px", border: 0, borderRadius: 6, background: "var(--background-tertiary, #111214)", color: "var(--text-normal, #f2f3f5)", fontSize: 13 }}
                    />
                    <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", margin: "8px -4px", scrollbarWidth: "thin", scrollbarColor: "var(--scrollbar-thin-thumb, #1a1b1e) transparent" }}>
                        {guilds.length === 0 && <div style={{ padding: 8, fontSize: 13, color: "var(--text-muted, #b5bac1)" }}>Nenhum servidor encontrado.</div>}
                        {guilds.map(guild => {
                            const icon = guild.icon && IconUtils.getGuildIconURL({ id: guild.id, icon: guild.icon, size: 64 });
                            return (
                                <label key={guild.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 4px", borderRadius: 6, cursor: "pointer" }}>
                                    {icon
                                        ? <img src={icon} width={32} height={32} alt="" style={{ borderRadius: 10, flexShrink: 0 }} />
                                        : <span aria-hidden="true" style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--background-secondary, #2b2d31)", fontWeight: 600 }}>{guild.name[0] ?? "?"}</span>}
                                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13 }} title={guild.name}>{guild.name}</span>
                                    <span style={{ position: "relative", display: "flex", flexShrink: 0 }}>
                                        <input
                                            type="checkbox"
                                            checked={muteExceptions.includes(guild.id)}
                                            onChange={e => changeMuteException(guild.id, e.currentTarget.checked)}
                                            style={{ appearance: "none", width: 18, height: 18, margin: 0, borderRadius: "50%", cursor: "pointer", border: muteExceptions.includes(guild.id) ? "2px solid var(--brand-500, #5865f2)" : "2px solid var(--interactive-normal, #b5bac1)", background: muteExceptions.includes(guild.id) ? "var(--brand-500, #5865f2)" : "transparent" }}
                                        />
                                        {muteExceptions.includes(guild.id) && (
                                            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", top: 3, left: 3, pointerEvents: "none" }}>
                                                <path d="m5 12 4 4L19 6" />
                                            </svg>
                                        )}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                    <Button
                        type="button"
                        variant={muteAllActive ? "dangerSecondary" : "primary"}
                        size="small"
                        onClick={toggleMuteAll}
                        style={{ width: "100%", flexShrink: 0 }}
                    >
                        {muteAllActive ? "Restaurar configurações anteriores" : "Silenciar servidores"}
                    </Button>
                </div>,
                document.body
            )}
        </>
    );
}

const ReadAll = ErrorBoundary.wrap(ReadAllButton, { noop: true });
const MuteAll = ErrorBoundary.wrap(MuteAllButton, { noop: true });

export default definePlugin({
    name: "DiscordUtils",
    description: "Favoritos de canais de voz, leitura de notificações e silenciamento de servidores.",
    authors: [{ name: "Heyash", id: 664977206505897984n }],
    dependencies: ["ServerListAPI"],
    settings,
    contextMenus: { "channel-context": channelMenuPatch },

    start() {
        addServerListElement(ServerListRenderPosition.Above, MuteAll);
        addServerListElement(ServerListRenderPosition.Above, ReadAll);
        addServerListElement(ServerListRenderPosition.Above, Favorites);
        const readAll = isPluginEnabled("ReadAllNotificationsButton") && (plugins.ReadAllNotificationsButton as any)?.renderReadAllButton;
        if (readAll) removeServerListElement(ServerListRenderPosition.Above, readAll);
    },
    stop() {
        if (settings.store.muteAllActive) toggleMuteAll();
        removeServerListElement(ServerListRenderPosition.Above, Favorites);
        removeServerListElement(ServerListRenderPosition.Above, ReadAll);
        removeServerListElement(ServerListRenderPosition.Above, MuteAll);
        const readAll = isPluginEnabled("ReadAllNotificationsButton") && (plugins.ReadAllNotificationsButton as any)?.renderReadAllButton;
        if (readAll) addServerListElement(ServerListRenderPosition.Above, readAll);
    },
});
