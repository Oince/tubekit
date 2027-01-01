// ==UserScript==
// @name         Tubekit
// @namespace    oince.tubekit
// @version      0.12.4
// @author       Oince
// @description  개인용 YouTube 편의 기능 모음.
// @downloadURL  https://raw.githubusercontent.com/Oince/tubekit/main/tubekit.user.js
// @updateURL    https://raw.githubusercontent.com/Oince/tubekit/main/tubekit.user.js
// @match        https://www.youtube.com/*
// @match        https://m.youtube.com/*
// @match        https://www.youtube-nocookie.com/*
// @grant        window.onurlchange
// @run-at       document-start
// ==/UserScript==

(function() {
	"use strict";
	var PLAYER_ID = "movie_player";
	var AD_CLASSES = ["ad-showing", "ad-interrupting"];
	var WATCH_SELECTOR = "ytd-watch-flexy";
	var VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
	var SHORTS_PATH = /^\/shorts\/([^/]+)\/?$/;
	var EMBED_SHORTS_OR_CHAT_PATH = /^\/(embed|shorts|live_chat)(\/|$)/;
	var CHAT_PATH = /^\/live_chat(_replay)?(\/|$)/;
	var CHAT_REPLAY_PATH = /^\/live_chat_replay(\/|$)/;
	var PLAYING_STATE = 1;
	var STOPPED_STATES = [
		-1,
		0,
		5
	];
	var PLAYER_SELECTOR = `#${PLAYER_ID}`;
	var NOT_AD_SELECTOR = AD_CLASSES.map((name) => `:not(.${name})`).join("");
	var AD_PLAYER_SELECTORS = AD_CLASSES.map((name) => `${PLAYER_SELECTOR}.${name}`);
	var PLAYER_AREA_SELECTOR = `${PLAYER_SELECTOR}, ytd-player`;
	var PRIMARY_SELECTOR = "#primary";
	var SECONDARY_SELECTOR = "#secondary";
	var SECONDARY_INNER_SELECTOR = "#secondary-inner";
	var PANEL_CONTAINER_SELECTORS = ["#panels", "#chat-container"];
	var RELATED_SELECTORS = ["#related", "ytd-watch-next-secondary-results-renderer#related"];
	var COMMENTS_SELECTOR = "ytd-comments#comments";
	var COMMENTS_HOME_SELECTOR = `${PRIMARY_SELECTOR} #below`;
	var VIDEO_PREVIEW_SELECTOR = "#video-preview";
	var PAGE_VIDEO_ID_ATTRIBUTE = "video-id";
	var FULLSCREEN_ATTRIBUTE = "fullscreen";
	var WATCH_HIDDEN_ATTRIBUTE = "hidden";
	var TWO_COLUMN_PRESENT = ["is-two-columns_"];
	var TWO_COLUMN_ABSENT = ["theater", FULLSCREEN_ATTRIBUTE];
	var TWO_COLUMN_SELECTOR = [
		WATCH_SELECTOR,
		...TWO_COLUMN_PRESENT.map((name) => `[${name}]`),
		...TWO_COLUMN_ABSENT.map((name) => `:not([${name}])`)
	].join("");
	var NOT_TWO_COLUMN_SELECTORS = [...TWO_COLUMN_PRESENT.map((name) => `${WATCH_SELECTOR}:not([${name}])`), ...TWO_COLUMN_ABSENT.map((name) => `${WATCH_SELECTOR}[${name}]`)];
	var SCREEN_ATTRIBUTES = [
		...TWO_COLUMN_PRESENT,
		...TWO_COLUMN_ABSENT,
		PAGE_VIDEO_ID_ATTRIBUTE
	];
	var CHAT_FRAME_SELECTOR = "ytd-live-chat-frame";
	var CHAT_COLLAPSED_ATTRIBUTE = "collapsed";
	var PANEL_SELECTOR = "ytd-engagement-panel-section-list-renderer";
	var PANEL_VISIBILITY_ATTRIBUTE = "visibility";
	var PANEL_EXPANDED_VALUE = "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED";
	var PANEL_COMMENTS_TARGET_ID = "engagement-panel-comments-section";
	var SIDE_RAIL_ATTRIBUTE = "show-fixed-side-menu";
	var SIDE_RAIL_PANEL_OPEN_ATTRIBUTE = "fixed-panel-expanded";
	var SIDE_RAIL_SELECTOR = `[${SIDE_RAIL_ATTRIBUTE}]`;
	var NOT_SIDE_RAIL_PANEL_OPEN_SELECTOR = `:not([${SIDE_RAIL_PANEL_OPEN_ATTRIBUTE}])`;
	var YOUTUBE_PANEL_ATTRIBUTES = [
		PANEL_VISIBILITY_ATTRIBUTE,
		"hidden",
		CHAT_COLLAPSED_ATTRIBUTE
	];
	function isDesktopSite() {
		return location.hostname === "www.youtube.com";
	}
	function isMobileSite() {
		return location.hostname === "m.youtube.com";
	}
	function urlVideoId() {
		try {
			return new URL(location.href).searchParams.get("v") || null;
		} catch {
			return null;
		}
	}
	function isVideoPage() {
		return location.pathname === "/watch" && Boolean(urlVideoId());
	}
	function videoPageId() {
		return isVideoPage() ? urlVideoId() : null;
	}
	function isVideoId(value) {
		return typeof value === "string" && VIDEO_ID_PATTERN.test(value);
	}
	function shortsVideoId() {
		const match = SHORTS_PATH.exec(location.pathname);
		return match && isVideoId(match[1]) ? match[1] : null;
	}
	function isEmbedShortsOrChatPage() {
		return EMBED_SHORTS_OR_CHAT_PATH.test(location.pathname);
	}
	function isChatPage() {
		return CHAT_PATH.test(location.pathname);
	}
	function isChatReplayPage() {
		return CHAT_REPLAY_PATH.test(location.pathname);
	}
	function findPlayer() {
		return document.getElementById(PLAYER_ID);
	}
	function playerContaining(node) {
		if (!node || typeof node.closest !== "function") return null;
		return node.closest(PLAYER_SELECTOR);
	}
	function playerOfMediaEvent(event) {
		const target = event?.target;
		if (!target || target.tagName !== "VIDEO") return null;
		return playerContaining(target);
	}
	function isPlayerArea(node) {
		return Boolean(node && typeof node.closest === "function" && node.closest(PLAYER_AREA_SELECTOR));
	}
	function isAdShowing(player) {
		return Boolean(player) && AD_CLASSES.some((name) => player.classList.contains(name));
	}
	function findWatch(player) {
		const holder = player && typeof player.closest === "function" ? player.closest(WATCH_SELECTOR) : null;
		if (holder) return holder;
		const watches = [...document.querySelectorAll(WATCH_SELECTOR)];
		if (watches.length <= 1) return watches[0] || null;
		return watches.find((watch) => !watch.hidden && watch.getClientRects().length > 0) || watches.at(-1) || null;
	}
	function call(player, method, ...args) {
		if (!player || typeof player[method] !== "function") throw new TypeError(`player.${method} is unavailable`);
		return player[method](...args);
	}
	function playerVideoId(player) {
		try {
			return call(player, "getVideoData").video_id || null;
		} catch {
			return null;
		}
	}
	function currentVideoId(player = findPlayer()) {
		if (isVideoPage()) return urlVideoId();
		return isAdShowing(player) ? null : playerVideoId(player);
	}
	function playerFollowsVideo(player, videoId) {
		if (!videoId || playerVideoId(player) !== videoId) return false;
		try {
			const responseId = call(player, "getPlayerResponse")?.videoDetails?.videoId;
			return !responseId || responseId === videoId;
		} catch {
			return true;
		}
	}
	function pageVideoId(watch) {
		return watch?.getAttribute(PAGE_VIDEO_ID_ATTRIBUTE) || null;
	}
	function pageFollowsUrl(watch) {
		const videoId = urlVideoId();
		return Boolean(videoId && videoId === pageVideoId(watch));
	}
	function findApp() {
		return document.querySelector("ytd-app");
	}
	function isBrowserFullscreen() {
		return Boolean(document.fullscreenElement);
	}
	function isFullscreen(watch) {
		return isBrowserFullscreen() || Boolean(watch?.hasAttribute(FULLSCREEN_ATTRIBUTE));
	}
	function hasTwoColumnMarks(watch) {
		if (!watch || isBrowserFullscreen()) return false;
		return TWO_COLUMN_PRESENT.every((name) => watch.hasAttribute(name)) && TWO_COLUMN_ABSENT.every((name) => !watch.hasAttribute(name));
	}
	function isTwoColumnScreen(watch) {
		return isVideoPage() && hasTwoColumnMarks(watch);
	}
	function isWatchHidden(watch) {
		return !watch || watch.hasAttribute("hidden");
	}
	function isTwoColumnScreenLeft(watch) {
		return !isVideoPage() && hasTwoColumnMarks(watch) && !isWatchHidden(watch);
	}
	function findSecondaryInner(watch) {
		return watch?.querySelector("#secondary-inner") || null;
	}
	function findCommentsHome(watch) {
		return watch?.querySelector(COMMENTS_HOME_SELECTOR) || watch?.querySelector("#primary") || null;
	}
	var CHAT_PANEL = "chat";
	var ENGAGEMENT_KIND = "engagement";
	var PANEL_REQUEST_ACTION = "yt-engagement-panel-visible-changed";
	var PANEL_TITLE_SELECTOR = "ytd-engagement-panel-title-header-renderer [id=\"title-text\"]";
	var CHAT_HEADER_SELECTOR = "yt-live-chat-header-renderer";
	var CHAT_TITLE_SELECTORS = ["#label-text", "#title"];
	function isDisplayed(node) {
		return node.getClientRects().length > 0;
	}
	function findYoutubePanels(watch) {
		const inner = findSecondaryInner(watch);
		if (!inner) return [];
		const countsComments = watch.hasAttribute(SIDE_RAIL_ATTRIBUTE);
		const selector = [`${CHAT_FRAME_SELECTOR}:not([${CHAT_COLLAPSED_ATTRIBUTE}])`, `${PANEL_SELECTOR}[${PANEL_VISIBILITY_ATTRIBUTE}="${PANEL_EXPANDED_VALUE}"]`].join(", ");
		return [...inner.querySelectorAll(selector)].filter((node) => (countsComments || node.matches(CHAT_FRAME_SELECTOR) || (node.getAttribute("target-id") || "") !== PANEL_COMMENTS_TARGET_ID) && isDisplayed(node)).map((element) => ({
			element,
			kind: element.matches(CHAT_FRAME_SELECTOR) ? CHAT_PANEL : ENGAGEMENT_KIND
		}));
	}
	function findChatFrame(chat) {
		return chat?.querySelector("iframe") || null;
	}
	function frameDocument(frame) {
		try {
			return frame?.contentDocument || null;
		} catch {
			return null;
		}
	}
	var chatDocument = (chat) => frameDocument(findChatFrame(chat));
	function textOf(node) {
		return (node?.textContent || "").replace(/\s+/g, " ").trim();
	}
	function youtubePanelTitle(panel) {
		if (panel.kind === "chat") {
			const header = chatDocument(panel.element)?.querySelector(CHAT_HEADER_SELECTOR);
			for (const selector of CHAT_TITLE_SELECTORS) {
				const title = textOf(header?.querySelector(selector));
				if (title) return title;
			}
			return "";
		}
		return textOf(panel.element.querySelector(PANEL_TITLE_SELECTOR));
	}
	function watchChatTitle(frame, onChange) {
		let observer = null;
		let observed = null;
		const stopObserving = () => {
			observer?.disconnect();
			observer = null;
			observed = null;
		};
		const attach = () => {
			const doc = frameDocument(frame);
			const header = doc?.querySelector(CHAT_HEADER_SELECTOR);
			if (header && header === observed) return;
			stopObserving();
			observed = header || doc?.documentElement || null;
			if (!observed) return;
			observer = new MutationObserver(() => {
				if (!header && doc.querySelector(CHAT_HEADER_SELECTOR)) {
					attach();
					onChange();
				} else if (header) onChange();
			});
			observer.observe(observed, {
				childList: true,
				subtree: true,
				characterData: true
			});
		};
		const onLoad = () => {
			attach();
			onChange();
		};
		frame.addEventListener("load", onLoad);
		attach();
		return () => {
			frame.removeEventListener("load", onLoad);
			stopObserving();
		};
	}
	function watchPanelRequests(onRequest, signal) {
		document.addEventListener("yt-action", (event) => {
			const detail = event.detail;
			if (detail?.actionName !== PANEL_REQUEST_ACTION) return;
			const data = Array.isArray(detail.args) ? detail.args[0] : null;
			onRequest({
				targetId: typeof data?.targetId === "string" ? data.targetId : "",
				title: data?.header?.engagementPanelTitleHeaderRenderer?.title?.runs?.map((run) => run.text).join("") || ""
			});
		}, {
			capture: true,
			signal
		});
	}
	function panelOfRequest(panels, { targetId, title }) {
		const engagement = panels.filter((panel) => panel.kind === ENGAGEMENT_KIND);
		const byTarget = targetId && engagement.find((panel) => panel.element.getAttribute("target-id") === targetId);
		if (byTarget) return byTarget;
		return title && engagement.find((panel) => youtubePanelTitle(panel) === title) || null;
	}
	function videoAspectRatio(player) {
		try {
			const ratio = Number(call(player, "getVideoAspectRatio"));
			return Number.isFinite(ratio) && ratio > 0 ? ratio : NaN;
		} catch {
			return NaN;
		}
	}
	function videoContentRect(player) {
		try {
			const rect = call(player, "getVideoContentRect");
			return rect && rect.width > 0 && rect.height > 0 ? rect : null;
		} catch {
			return null;
		}
	}
	function playerState(player) {
		try {
			return call(player, "getPlayerState");
		} catch {
			return null;
		}
	}
	function isPlaying(player) {
		return playerState(player) === PLAYING_STATE;
	}
	function isStopped(player) {
		return STOPPED_STATES.includes(playerState(player));
	}
	function videoKeywords(player) {
		try {
			const keywords = call(player, "getPlayerResponse").videoDetails.keywords;
			return Array.isArray(keywords) ? keywords.filter((keyword) => typeof keyword === "string") : [];
		} catch {
			return [];
		}
	}
	function setVideoKeywords(player, keywords) {
		try {
			call(player, "updateVideoData", { keywords });
			return true;
		} catch {
			return false;
		}
	}
	function availableQualities(player) {
		try {
			const data = call(player, "getAvailableQualityData");
			return Array.isArray(data) ? data : [];
		} catch {
			return [];
		}
	}
	function setPlaybackQuality(player, quality, ...format) {
		try {
			call(player, "setPlaybackQualityRange", quality, quality, ...format);
			return true;
		} catch {
			return false;
		}
	}
	function requestLayout() {
		window.dispatchEvent(new Event("resize"));
	}
	function findNativeComments(watch, ignoreInside = null) {
		if (!watch) return null;
		return [...watch.querySelectorAll("ytd-comments#comments")].find((node) => !(ignoreInside && node.closest(ignoreInside)) && node.closest("#primary")) || null;
	}
	function findNativeRelated(watch) {
		const secondaryInner = findSecondaryInner(watch);
		if (!secondaryInner) return null;
		return [...secondaryInner.children].find((child) => child.matches(RELATED_SELECTORS.join(", "))) || null;
	}
	function findVideoPreview() {
		const app = findApp();
		if (!app) return null;
		return [...app.children].find((child) => child.matches(VIDEO_PREVIEW_SELECTOR)) || null;
	}
	function supportsVideoPreviewAnchoring() {
		return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("anchor-name", "--a") && CSS.supports("position-anchor", "--a") && CSS.supports("top", "anchor(top)") && CSS.supports("width", "anchor-size(width)");
	}
	var DESKTOP_ORIGIN = "https://www.youtube.com";
	var MOBILE_ORIGIN = "https://m.youtube.com";
	var BLANK_PATH = "/robots.txt";
	var DESKTOP_BLANK_ADDRESS = `${DESKTOP_ORIGIN}${BLANK_PATH}`;
	var DESKTOP_SETUP_PATTERN = /"appInstallData":"([^"]+)"/;
	var MOBILE_VIDEO_INFO_SELECTOR = "ytm-slim-video-metadata-section-renderer";
	var MOBILE_BELOW_PLAYER_SELECTOR = ".watch-below-the-player";
	var MOBILE_PLAYER_AREA_SELECTOR = "#player-container-id";
	var NEXT_ADDRESS = "/youtubei/v1/next";
	var CHAT_REQUEST = `${NEXT_ADDRESS}?prettyPrint=false&fields=contents.twoColumnWatchNextResults.conversationBar.liveChatRenderer(isReplay,continuations)`;
	var CHAT_CLOSE_SELECTOR = "#close-button";
	var CHAT_MENU_SELECTOR = "tp-yt-iron-dropdown";
	var DARK_BELOW = 128;
	var LOGIN_COOKIE = /(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)/;
	var MOBILE_WATCH_SELECTOR = "ytm-watch";
	var MOBILE_COMMENTS_SELECTOR = `.${PANEL_COMMENTS_TARGET_ID}`;
	var MOBILE_COMMENT_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comment-thread-renderer`;
	var MOBILE_COMMENTS_HEADER_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comments-header-renderer`;
	var MOBILE_COMMENTS_TITLE_SELECTOR = ".engagement-panel-section-list-title-and-context-wrapper";
	var MOBILE_COMMENTS_SCROLLER_SELECTOR = ".engagement-panel-content-wrapper";
	var COMMENTS_REQUEST_FIELD = 6;
	var COMMENTS_OPTIONS_FIELD = 4;
	var COMMENTS_SORT_FIELD = 6;
	var COMMENTS_PINNED_PREVIEW_FIELD = 37;
	var NEWEST_SORT = 1;
	var COMMENT_EXTRAS_REQUEST = `${NEXT_ADDRESS}?prettyPrint=false&fields=frameworkUpdates.entityBatchUpdate.mutations.payload(commentEntityPayload(properties.commentId,translateData),commentSurfaceEntityPayload.imageAttachmentViewModel)`;
	var TRANSLATION_REQUEST = "/youtubei/v1/comment/perform_comment_action?prettyPrint=false";
	var COMMENTS_TIMEOUT = 1e4;
	var MOBILE_COMMENTS_CURSOR_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-continuation-item-renderer`;
	var MOBILE_COMMENT_ITEM_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comment-renderer`;
	var MOBILE_LINK_CLASS = "ytAttributedStringLink ytAttributedStringLinkCallToActionColor";
	var MOBILE_COMMENT_TEXT_CLASS = "YtmCommentRendererText";
	var MOBILE_COMMENT_GIF_NOTICE_CLASS = "YtmCommentRendererUnsupportedText";
	var MOBILE_COMMENT_DETAILS_CLASS = "YtmCommentRendererDetails";
	var MOBILE_COMMENT_ICON_SELECTOR = ".YtmCommentRendererIconContainer";
	var MOBILE_REPLIES_SELECTOR = `${MOBILE_COMMENTS_SELECTOR} ytm-comment-replies-renderer`;
	var MOBILE_REPLY_NAME = "ytm-comment-renderer";
	var MOBILE_REPLIES_CURSOR_NAME = "ytm-continuation-item-renderer";
	var REPLY_PARENTS_REQUEST = `${NEXT_ADDRESS}?prettyPrint=false&fields=onResponseReceivedEndpoints`;
	var REPLIES_OPTIONS_FIELD = 3;
	var REPLIES_SIZE_FIELD = 9;
	var REPLY_PARENTS_SIZE = 500;
	function findMobileVideoInfo() {
		return document.querySelector(MOBILE_VIDEO_INFO_SELECTOR);
	}
	function mobilePlayerBottom() {
		return document.querySelector(MOBILE_PLAYER_AREA_SELECTOR)?.getBoundingClientRect().bottom || 0;
	}
	function isDarkPage() {
		const channels = getComputedStyle(document.documentElement).backgroundColor.match(/[\d.]+/g)?.map(Number);
		if (!channels || channels[3] === 0) return false;
		return Math.max(...channels.slice(0, 3)) < DARK_BELOW;
	}
	function playbackTime(player) {
		try {
			const time = call(player, "getCurrentTime");
			return Number.isFinite(time) ? time : null;
		} catch {
			return null;
		}
	}
	async function loginHeaders() {
		const secret = window.ytcfg.get("LOGGED_IN") && LOGIN_COOKIE.exec(document.cookie)?.[1];
		if (!secret) return {};
		const time = Math.floor(Date.now() / 1e3);
		const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${time} ${secret} ${location.origin}`));
		const headers = {
			authorization: `SAPISIDHASH ${time}_${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`,
			"x-goog-authuser": String(window.ytcfg.get("SESSION_INDEX") ?? 0)
		};
		const channel = window.ytcfg.get("DELEGATED_SESSION_ID");
		if (channel) headers["x-goog-pageid"] = channel;
		return headers;
	}
	function canRequestChat() {
		return Boolean(window.ytcfg?.get?.("INNERTUBE_CLIENT_VERSION"));
	}
	async function askDesktop(address, body, { client, signal, anonymous = false } = {}) {
		const response = await fetch(address, {
			method: "POST",
			credentials: anonymous ? "omit" : "same-origin",
			headers: {
				"content-type": "application/json",
				...anonymous ? {} : await loginHeaders()
			},
			body: JSON.stringify({
				context: { client: {
					clientName: "WEB",
					clientVersion: window.ytcfg.get("INNERTUBE_CLIENT_VERSION"),
					...client
				} },
				...body
			}),
			signal
		});
		if (!response.ok) throw new Error(`${address.split("?")[0]} failed with ${response.status}`);
		return response.json();
	}
	async function requestChat(videoId, signal) {
		const chat = (await askDesktop(CHAT_REQUEST, { videoId }, { signal })).contents?.twoColumnWatchNextResults?.conversationBar?.liveChatRenderer;
		if (!chat) return null;
		if (!chat.isReplay) return {
			replay: false,
			videoId
		};
		const continuation = chat.continuations?.[0]?.reloadContinuationData?.continuation;
		return continuation ? {
			replay: true,
			continuation
		} : null;
	}
	function chatAddress(chat, dark) {
		const url = new URL(chat.replay ? "/live_chat_replay" : "/live_chat", DESKTOP_ORIGIN);
		if (chat.replay) url.searchParams.set("continuation", decodeURIComponent(chat.continuation));
		else {
			url.searchParams.set("v", chat.videoId);
			url.searchParams.set("embed_domain", new URL(MOBILE_ORIGIN).hostname);
		}
		if (dark) url.searchParams.set("dark_theme", "1");
		return url.href;
	}
	function findChatCloseHolder() {
		return document.querySelector(`${CHAT_HEADER_SELECTOR} > ${CHAT_CLOSE_SELECTOR}`);
	}
	function isChatClose(node) {
		return Boolean(node && typeof node.closest === "function" && node.closest(`${CHAT_HEADER_SELECTOR} > ${CHAT_CLOSE_SELECTOR}`));
	}
	function isChatHeader(node) {
		return Boolean(node && typeof node.closest === "function" && node.closest(CHAT_HEADER_SELECTOR) && !node.closest(CHAT_MENU_SELECTOR));
	}
	function reportTimeToChat(time) {
		window.postMessage({ "yt-player-video-progress": time }, location.origin);
	}
	function findMobileComments() {
		const panel = document.querySelector(MOBILE_COMMENTS_SELECTOR);
		const title = panel?.querySelector(MOBILE_COMMENTS_TITLE_SELECTOR);
		const scroller = panel?.querySelector(MOBILE_COMMENTS_SCROLLER_SELECTOR);
		return title && scroller ? {
			panel,
			title,
			scroller
		} : null;
	}
	function mobileCommentsLoaded() {
		return Boolean(document.querySelector(MOBILE_COMMENTS_HEADER_SELECTOR));
	}
	function mobileCommentsAnswer() {
		return document.querySelector(MOBILE_COMMENTS_HEADER_SELECTOR)?.data ?? null;
	}
	function decodeToken(token) {
		const text = atob(decodeURIComponent(token).replace(/-/g, "+").replace(/_/g, "/"));
		return Uint8Array.from(text, (char) => char.charCodeAt(0));
	}
	function encodeToken(bytes) {
		return encodeURIComponent(btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_"));
	}
	function readNumber(bytes, start) {
		let value = 0;
		for (let at = start, scale = 1; at < bytes.length; at++, scale *= 128) {
			value += (bytes[at] & 127) * scale;
			if (bytes[at] < 128) return {
				value,
				end: at + 1
			};
		}
		throw new Error("the token ended inside a number");
	}
	function writeNumber(value) {
		const bytes = [];
		for (let rest = value;; rest = Math.floor(rest / 128)) {
			if (rest < 128) return [...bytes, rest];
			bytes.push(rest % 128 + 128);
		}
	}
	function readFields(bytes) {
		const fields = [];
		for (let at = 0; at < bytes.length;) {
			const tag = readNumber(bytes, at);
			const number = Math.floor(tag.value / 8);
			const kind = tag.value % 8;
			const first = readNumber(bytes, tag.end);
			if (kind !== 0 && kind !== 2) throw new Error(`the token has an unknown field kind ${kind}`);
			const end = kind === 2 ? first.end + first.value : first.end;
			if (end > bytes.length) throw new Error("the token ended inside a field");
			fields.push({
				number,
				bytes: [...bytes.slice(at, end)],
				content: kind === 2 ? bytes.slice(first.end, end) : null
			});
			at = end;
		}
		return fields;
	}
	function rewriteField(bytes, number, rewrite) {
		let found = false;
		const result = readFields(bytes).flatMap((field) => {
			if (field.number !== number || !field.content) return field.bytes;
			found = true;
			const content = rewrite(field.content);
			return [
				...writeNumber(number * 8 + 2),
				...writeNumber(content.length),
				...content
			];
		});
		if (!found) throw new Error(`the token has no field ${number}`);
		return result;
	}
	function resizeReplies(token, size) {
		const resize = (options) => {
			const fields = readFields(options);
			const field = fields.find(({ number }) => number === REPLIES_SIZE_FIELD);
			if (!field) throw new Error("the token has no size");
			field.bytes = [...writeNumber(72), ...writeNumber(size)];
			return fields.flatMap(({ bytes }) => bytes);
		};
		return encodeToken(rewriteField(decodeToken(token), COMMENTS_REQUEST_FIELD, (request) => rewriteField(request, REPLIES_OPTIONS_FIELD, resize)));
	}
	function sortByNewest(options) {
		const fields = readFields(options).filter((field) => field.number !== COMMENTS_PINNED_PREVIEW_FIELD);
		const sort = fields.find((field) => field.number === COMMENTS_SORT_FIELD);
		if (!sort) throw new Error("the token has no sort");
		sort.bytes = [...writeNumber(48), NEWEST_SORT];
		return fields.flatMap((field) => field.bytes);
	}
	function newestCommentsToken(token) {
		try {
			return encodeToken(rewriteField(decodeToken(token), COMMENTS_REQUEST_FIELD, (request) => rewriteField(request, COMMENTS_OPTIONS_FIELD, sortByNewest)));
		} catch {
			return null;
		}
	}
	function tokenNamesVideo(token, videoId) {
		try {
			return String.fromCharCode(...decodeToken(token)).includes(videoId);
		} catch {
			return false;
		}
	}
	function findMobileCommentsRequest(videoId) {
		const panels = document.querySelector(MOBILE_WATCH_SELECTOR)?.data?.engagementPanels;
		if (!Array.isArray(panels)) return null;
		const request = panels.map((panel) => panel?.engagementPanelSectionListRenderer).find((panel) => [panel?.targetId, panel?.panelIdentifier].includes(PANEL_COMMENTS_TARGET_ID))?.content?.sectionListRenderer?.contents?.flatMap((section) => section?.itemSectionRenderer?.contents ?? []).map((item) => item?.continuationItemRenderer?.continuationEndpoint?.continuationCommand).find((command) => typeof command?.token === "string");
		return request && tokenNamesVideo(request.token, videoId) ? request : null;
	}
	function runMobileCommand(command) {
		window.dispatchEvent(new CustomEvent("yt-innertube-command", { detail: command }));
	}
	function reloadMobileComments(token) {
		runMobileCommand({
			commandMetadata: { webCommandMetadata: {
				sendPost: true,
				apiUrl: NEXT_ADDRESS
			} },
			continuationCommand: {
				token,
				request: "CONTINUATION_REQUEST_TYPE_WATCH_NEXT"
			}
		});
	}
	function findMobileCommentItems() {
		return [...document.querySelectorAll(MOBILE_COMMENT_ITEM_SELECTOR)];
	}
	function threadOf(commentId) {
		return commentId.split(".")[0];
	}
	function threadOfCursor(holder) {
		const id = holder.closest(MOBILE_COMMENT_SELECTOR)?.querySelector(MOBILE_COMMENT_ITEM_SELECTOR)?.data?.commentId;
		return typeof id === "string" ? threadOf(id) : null;
	}
	function readMobileComment(item) {
		const id = item.data?.commentId;
		if (typeof id !== "string") return null;
		return {
			id,
			thread: id.includes(".") ? threadOf(id) : null,
			gifId: item.data.imageAttachmentViewModel?.commentImageAttachmentViewModel?.externalImageId ?? null,
			source: item.data.contentText?.runs?.map((run) => run.text).join("") ?? ""
		};
	}
	function findMobileCommentParts(item) {
		return {
			text: item.querySelector(`.${MOBILE_COMMENT_TEXT_CLASS}:not(.${MOBILE_COMMENT_GIF_NOTICE_CLASS})`),
			gifNotice: item.querySelector(`.${MOBILE_COMMENT_GIF_NOTICE_CLASS}`),
			details: item.querySelector(`.${MOBILE_COMMENT_DETAILS_CLASS}`)
		};
	}
	function isInMobileComments(node) {
		return Boolean(node.closest?.(MOBILE_COMMENTS_SELECTOR));
	}
	function upcomingMobileCommentCursors() {
		return [...document.querySelectorAll(MOBILE_COMMENTS_CURSOR_SELECTOR)].flatMap((holder) => {
			const token = holder.data?.continuationEndpoint?.continuationCommand?.token;
			return typeof token === "string" ? [{
				holder,
				token,
				thread: threadOfCursor(holder)
			}] : [];
		});
	}
	function pressedMobileCommentCursor(event) {
		const holder = event.target.closest?.(MOBILE_COMMENTS_CURSOR_SELECTOR);
		const token = holder?.data?.button?.buttonRenderer?.command?.continuationCommand?.token;
		return typeof token === "string" ? {
			token,
			thread: threadOfCursor(holder)
		} : null;
	}
	function findInside(value, name) {
		if (!value || typeof value !== "object") return null;
		if (value[name]) return value[name];
		for (const child of Object.values(value)) {
			const found = findInside(child, name);
			if (found) return found;
		}
		return null;
	}
	function readGif(attachment) {
		const view = attachment?.commentImageAttachmentViewModel;
		const source = view?.image?.sources?.[0];
		const width = view?.width ?? source?.width;
		const height = view?.height ?? source?.height;
		if (!view?.externalImageId || !source?.url || !(width > 0) || !(height > 0)) return null;
		return {
			id: view.externalImageId,
			url: source.url,
			ratio: width / height,
			label: view.rendererContext?.accessibilityContext?.label ?? ""
		};
	}
	function readTranslation(comment) {
		const id = comment?.properties?.commentId;
		const label = comment?.translateData?.text;
		const action = findInside(comment?.translateData?.translateComment, "performCommentActionEndpoint")?.action;
		return id && typeof label === "string" && typeof action === "string" ? {
			id,
			label,
			action
		} : null;
	}
	function commentsClient() {
		return {
			hl: window.ytcfg.get("HL"),
			visitorData: window.ytcfg.get("VISITOR_DATA")
		};
	}
	async function requestCommentExtras(token, signal) {
		const payloads = ((await askDesktop(COMMENT_EXTRAS_REQUEST, { continuation: token }, {
			client: commentsClient(),
			signal: AbortSignal.any([signal, AbortSignal.timeout(COMMENTS_TIMEOUT)])
		})).frameworkUpdates?.entityBatchUpdate?.mutations ?? []).map((mutation) => mutation.payload);
		return {
			comments: payloads.map((payload) => payload?.commentEntityPayload?.properties?.commentId).filter(Boolean),
			gifs: payloads.map((payload) => readGif(payload?.commentSurfaceEntityPayload?.imageAttachmentViewModel)).filter(Boolean),
			translations: payloads.map((payload) => readTranslation(payload?.commentEntityPayload)).filter(Boolean)
		};
	}
	async function requestCommentTranslation(action) {
		const translated = findInside((await askDesktop(TRANSLATION_REQUEST, { actions: [action] }, {
			client: commentsClient(),
			signal: AbortSignal.timeout(COMMENTS_TIMEOUT)
		})).frameworkUpdates, "translatedContent");
		if (!translated?.content) throw new Error("the translation came back empty");
		const links = (translated.commandRuns ?? []).map(({ startIndex = 0, length, onTap }) => ({
			start: startIndex,
			end: startIndex + length,
			url: findInside(onTap, "webCommandMetadata")?.url ?? null,
			command: onTap?.innertubeCommand
		})).filter((link) => link.url && link.end > link.start).sort((a, b) => a.start - b.start);
		return {
			text: translated.content,
			links
		};
	}
	function isDesktopBlankPage() {
		return location.origin === "https://www.youtube.com" && location.pathname === BLANK_PATH;
	}
	async function readDesktopSetup(videoId, signal) {
		const response = await fetch(`/live_chat?v=${encodeURIComponent(videoId)}`, {
			credentials: "omit",
			signal
		});
		return DESKTOP_SETUP_PATTERN.exec(await response.text())?.[1] ?? null;
	}
	function mobileCommentId(item) {
		const id = item.data?.commentId;
		return typeof id === "string" ? id : null;
	}
	function findMobileCommentIcon(item) {
		return item.querySelector(MOBILE_COMMENT_ICON_SELECTOR);
	}
	function findMobileReplyBoxes() {
		return [...document.querySelectorAll(MOBILE_REPLIES_SELECTOR)];
	}
	function mobileRepliesThread(box) {
		const comment = box.closest(MOBILE_COMMENT_SELECTOR)?.querySelector(MOBILE_REPLY_NAME);
		const id = comment && mobileCommentId(comment);
		return id ? threadOf(id) : null;
	}
	function repliesCursor(holder) {
		const command = holder?.data?.button?.buttonRenderer?.command?.continuationCommand;
		return typeof command?.token === "string" ? command : null;
	}
	function readMobileReplies(box) {
		const children = [...box.children];
		const more = children.find((child) => child.localName === MOBILE_REPLIES_CURSOR_NAME) ?? null;
		return {
			items: children.filter((child) => child.localName === MOBILE_REPLY_NAME),
			more,
			cursor: repliesCursor(more)
		};
	}
	function resizeCursor(cursor, size) {
		try {
			cursor.token = resizeReplies(cursor.token, size);
			return true;
		} catch {
			return false;
		}
	}
	function pressMobileReplies(box, size) {
		const { more, cursor } = readMobileReplies(box);
		const button = more?.querySelector("button");
		if (!button || !cursor || !resizeCursor(cursor, size)) return false;
		button.click();
		return true;
	}
	function pressedMobileReplies(event) {
		const holder = event.target.closest?.(MOBILE_COMMENTS_CURSOR_SELECTOR);
		const box = holder?.closest(MOBILE_REPLIES_SELECTOR);
		const cursor = repliesCursor(holder);
		return box && cursor ? {
			box,
			cursor,
			resize: (size) => resizeCursor(cursor, size)
		} : null;
	}
	async function requestReplyParents(token, setup, { loggedIn, signal }) {
		const items = ((await askDesktop(REPLY_PARENTS_REQUEST, { continuation: resizeReplies(token, REPLY_PARENTS_SIZE) }, {
			client: {
				...commentsClient(),
				configInfo: { appInstallData: setup }
			},
			anonymous: !loggedIn,
			signal: AbortSignal.any([signal, AbortSignal.timeout(COMMENTS_TIMEOUT)])
		})).onResponseReceivedEndpoints ?? []).flatMap((part) => (part.appendContinuationItemsAction ?? part.reloadContinuationItemsCommand)?.continuationItems ?? []);
		const parents = new Map();
		const walk = (list, parent) => {
			for (const item of list ?? []) {
				const thread = item.commentThreadRenderer;
				const id = thread?.commentViewModel?.commentViewModel?.commentId;
				if (!id) continue;
				parents.set(id, parent);
				walk(thread.replies?.commentRepliesRenderer?.subThreads, id);
			}
		};
		walk(items, null);
		if (!parents.size) return null;
		return {
			parents,
			next: findInside(items.find((item) => item.continuationItemRenderer), "continuationCommand")?.token ?? null
		};
	}
	function hideSignal(event) {
		event.stopImmediatePropagation();
	}
	function start$5() {
		if (!isMobileSite()) return () => {};
		const controller = new AbortController();
		const original = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
		Object.defineProperty(Document.prototype, "visibilityState", {
			...original,
			get: () => "visible"
		});
		window.addEventListener("webkitpresentationmodechanged", hideSignal, {
			capture: true,
			signal: controller.signal
		});
		return () => {
			controller.abort();
			Object.defineProperty(Document.prototype, "visibilityState", original);
		};
	}
	var background_play_default = {
		id: "background-play",
		start: start$5
	};
	var QUALITY_HEIGHT = {
		highres: 4320,
		hd2160: 2160,
		hd1440: 1440,
		hd1080: 1080,
		hd720: 720,
		large: 480,
		medium: 360,
		small: 240,
		tiny: 144
	};
	var MAX_HEIGHT = 2160;
	var applied = new WeakMap();
	function pickBest(entries) {
		let best = null;
		for (const entry of entries) {
			if (!entry || !entry.isPlayable) continue;
			const height = QUALITY_HEIGHT[entry.quality];
			if (!height || height > MAX_HEIGHT) continue;
			const bestHeight = best ? QUALITY_HEIGHT[best.quality] : 0;
			if (height > bestHeight) best = entry;
			else if (height === bestHeight && !best.paygatedQualityDetails && entry.paygatedQualityDetails) best = entry;
		}
		return best;
	}
	function applyMaxQuality(player) {
		const best = pickBest(availableQualities(player));
		if (!best) return false;
		return setPlaybackQuality(player, best.quality, ...best.paygatedQualityDetails ? [best.formatId] : []);
	}
	function handlePlaying(player) {
		if (isAdShowing(player)) return;
		const id = currentVideoId(player);
		if (!id || !playerFollowsVideo(player, id)) return;
		if (id === applied.get(player)) return;
		if (applyMaxQuality(player)) applied.set(player, id);
	}
	function start$4() {
		const controller = new AbortController();
		const stop = () => controller.abort();
		document.addEventListener("playing", (event) => {
			const player = playerOfMediaEvent(event);
			if (player) handlePlaying(player);
		}, {
			capture: true,
			signal: controller.signal
		});
		const existing = findPlayer();
		if (existing && isPlaying(existing)) handlePlaying(existing);
		return stop;
	}
	var max_quality_default = {
		id: "max-quality",
		frames: true,
		start: start$4
	};
	var SVG$1 = "http://www.w3.org/2000/svg";
	function closeIcon() {
		const svg = document.createElementNS(SVG$1, "svg");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "24");
		svg.setAttribute("height", "24");
		svg.setAttribute("aria-hidden", "true");
		const path = document.createElementNS(SVG$1, "path");
		path.setAttribute("d", "M5 5 19 19M19 5 5 19");
		path.setAttribute("fill", "none");
		path.setAttribute("stroke", "currentColor");
		path.setAttribute("stroke-width", "2");
		path.setAttribute("stroke-linecap", "round");
		svg.append(path);
		return svg;
	}
	var PREFIX$4 = "tubekit-mobile-chat";
	var MESSAGE_KEY$1 = PREFIX$4;
	var READY$1 = "ready";
	var CLOSE = "close";
	function watchDrag(target, { accepts = () => true, tell, signal }) {
		let drag = null;
		const find = (event) => [...event.changedTouches].find((touch) => touch.identifier === drag?.id);
		const finish = (canceled) => {
			if (drag.moved) tell({
				phase: canceled ? "cancel" : "end",
				distance: drag.distance
			});
			drag = null;
		};
		target.addEventListener("touchstart", (event) => {
			if (drag || event.touches.length > 1 || !accepts(event.target)) return;
			const [touch] = event.changedTouches;
			drag = {
				id: touch.identifier,
				startY: touch.screenY,
				distance: 0,
				moved: false
			};
		}, {
			passive: true,
			signal
		});
		target.addEventListener("touchmove", (event) => {
			if (!drag) return;
			event.preventDefault();
			const touch = find(event);
			if (!touch) return;
			drag.distance = touch.screenY - drag.startY;
			tell({
				phase: drag.moved ? "move" : "start",
				distance: drag.distance
			});
			drag.moved = true;
		}, {
			passive: false,
			signal
		});
		target.addEventListener("touchend", (event) => {
			if (find(event)) finish(false);
		}, { signal });
		target.addEventListener("touchcancel", (event) => {
			if (find(event)) finish(true);
		}, { signal });
	}
	var CLOSE_ID = `${PREFIX$4}-close`;
	var JUMP_SECONDS = 3;
	var REWIND_SECONDS = 1;
	function createCloseButton() {
		const button = document.createElement("button");
		button.id = CLOSE_ID;
		button.type = "button";
		button.setAttribute("aria-label", "닫기");
		button.style.cssText = "display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:8px;border:0;background:none;color:inherit;cursor:pointer";
		button.append(closeIcon());
		return button;
	}
	function startInChat() {
		const controller = new AbortController();
		const { signal } = controller;
		const replay = isChatReplayPage();
		let observer = null;
		let ready = false;
		let time = null;
		let reported = null;
		const tell = (message) => window.parent.postMessage({ [MESSAGE_KEY$1]: message }, MOBILE_ORIGIN);
		const reportTime = () => {
			if (!replay || !ready || time === null) return;
			if (reported === null || Math.abs(time - reported) > JUMP_SECONDS) reportTimeToChat(time + REWIND_SECONDS);
			reportTimeToChat(time);
			reported = time;
		};
		const prepareClose = () => {
			const holder = findChatCloseHolder();
			if (!holder) return;
			if (!replay && !holder.querySelector("button")) holder.append(createCloseButton());
			if (ready || !holder.querySelector("button")) return;
			ready = true;
			tell(READY$1);
			reportTime();
		};
		const connect = () => {
			observer = new MutationObserver(prepareClose);
			observer.observe(document, {
				childList: true,
				subtree: true
			});
			document.addEventListener("click", (event) => {
				if (isChatClose(event.target)) tell(CLOSE);
			}, {
				capture: true,
				signal
			});
			watchDrag(document, {
				accepts: isChatHeader,
				tell: (drag) => tell({ drag }),
				signal
			});
			prepareClose();
		};
		window.addEventListener("message", (event) => {
			if (event.origin !== "https://m.youtube.com" || event.source !== window.parent) return;
			const message = event.data?.[MESSAGE_KEY$1];
			if (!message) return;
			if (Number.isFinite(message.time)) time = message.time;
			if (!observer) connect();
			else reportTime();
		}, { signal });
		return () => {
			controller.abort();
			observer?.disconnect();
			document.getElementById(CLOSE_ID)?.remove();
		};
	}
	var DRAGGING = `${PREFIX$4}-dragging`;
	var SETTLING = `${PREFIX$4}-settling`;
	var CLOSE_DISTANCE = 100;
	function dragToClose(root, { canStart, onClose }) {
		let dragging = false;
		let timer = 0;
		const moveTo = (offset) => {
			root.style.transform = `translateY(${offset}px)`;
		};
		const settle = (offset, done) => {
			root.classList.add(SETTLING);
			moveTo(offset);
			timer = setTimeout(done, 200);
		};
		const rest = () => {
			root.classList.remove(DRAGGING, SETTLING);
			root.style.transform = "";
		};
		return {
			follow({ phase, distance }) {
				if (!Number.isFinite(distance)) return;
				if (phase === "start") dragging = !root.classList.contains(SETTLING) && canStart();
				if (!dragging) return;
				const offset = Math.max(0, distance);
				if (phase === "start" || phase === "move") {
					if (offset > 0) root.classList.add(DRAGGING);
					moveTo(offset);
					return;
				}
				dragging = false;
				if (phase === "end" && offset >= CLOSE_DISTANCE) settle(root.offsetHeight, onClose);
				else if (offset > 0) settle(0, rest);
				else rest();
			},
			stop: () => clearTimeout(timer)
		};
	}
	var CONNECT_INTERVAL = 500;
	var MAX_PLAYER_SHARE = .7;
	var MIN_KEYBOARD_HEIGHT = 120;
	function openPanel(chat, title, onClose) {
		const pageTop = window.scrollY;
		const restorePage = () => {
			if (window.scrollY !== pageTop) window.scrollTo(0, pageTop);
		};
		const dismiss = () => {
			restorePage();
			onClose();
		};
		const controller = new AbortController();
		const { signal } = controller;
		let timer = 0;
		const root = document.createElement("div");
		root.className = `${PREFIX$4}-panel`;
		const dark = isDarkPage();
		root.classList.toggle(`${PREFIX$4}-dark`, dark);
		const playerBottom = mobilePlayerBottom();
		if (playerBottom > 0 && playerBottom < window.innerHeight * MAX_PLAYER_SHARE) root.style.setProperty(`--${PREFIX$4}-top`, `${playerBottom}px`);
		const frame = document.createElement("iframe");
		frame.title = title;
		frame.src = chatAddress(chat, dark);
		const close = document.createElement("button");
		close.type = "button";
		close.setAttribute("aria-label", "닫기");
		close.append(closeIcon());
		close.addEventListener("click", dismiss);
		const handle = document.createElement("div");
		handle.className = `${PREFIX$4}-handle`;
		root.append(handle, frame, close);
		const sendTime = () => {
			const player = findPlayer();
			const videoId = currentVideoId(player);
			const known = !isAdShowing(player) && playerFollowsVideo(player, videoId);
			frame.contentWindow?.postMessage({ [MESSAGE_KEY$1]: { time: known ? playbackTime(player) : null } }, DESKTOP_ORIGIN);
		};
		const connect = () => {
			sendTime();
			timer = setTimeout(connect, CONNECT_INTERVAL);
		};
		window.addEventListener("message", (event) => {
			if (event.origin !== "https://www.youtube.com" || event.source !== frame.contentWindow) return;
			const message = event.data?.[MESSAGE_KEY$1];
			if (message === "close") dismiss();
			if (message?.drag) drag.follow(message.drag);
			if (message !== "ready") return;
			clearTimeout(timer);
			root.classList.add(`${PREFIX$4}-ready`);
			sendTime();
		}, { signal });
		for (const type of ["timeupdate", "seeking"]) document.addEventListener(type, (event) => {
			if (playerOfMediaEvent(event)) sendTime();
		}, {
			capture: true,
			signal
		});
		frame.addEventListener("load", () => {
			clearTimeout(timer);
			if (root.classList.contains(`tubekit-mobile-chat-ready`)) sendTime();
			else connect();
		}, { signal });
		const viewport = window.visualViewport;
		let typing = false;
		viewport?.addEventListener("resize", () => {
			const wasTyping = typing;
			typing = document.documentElement.clientHeight - viewport.height * viewport.scale > MIN_KEYBOARD_HEIGHT;
			if (wasTyping && !typing) restorePage();
		}, { signal });
		const drag = dragToClose(root, {
			canStart: () => {
				if (typing) frame.blur();
				return !typing;
			},
			onClose: dismiss
		});
		watchDrag(handle, {
			tell: drag.follow,
			signal
		});
		document.body.append(root);
		return () => {
			controller.abort();
			drag.stop();
			clearTimeout(timer);
			root.remove();
		};
	}
	function addStyle(id, css) {
		if (document.getElementById(id)) return;
		const style = document.createElement("style");
		style.id = id;
		style.textContent = css;
		(document.head || document.documentElement).append(style);
	}
	function removeStyle(id) {
		document.getElementById(id)?.remove();
	}
	var STYLE_ID$4 = `${PREFIX$4}-styles`;
	var HANDLE_HEIGHT = 24;
	var css$4 = `
  .${PREFIX$4}-open {
    display: block;
    box-sizing: border-box;
    width: calc(100% - 24px);
    height: 40px;
    margin: 4px 12px 12px;
    border: 0;
    border-radius: 20px;
    background: rgba(0, 0, 0, 0.05);
    color: #0f0f0f;
    font: 500 14px/40px Roboto, Arial, sans-serif;
  }
  .${PREFIX$4}-open.${PREFIX$4}-dark {
    background: rgba(255, 255, 255, 0.1);
    color: #f1f1f1;
  }
  .${PREFIX$4}-panel {
    position: fixed;
    top: var(--${PREFIX$4}-top, calc(48px + min(100vw, 100vh) * 9 / 16));
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 3;
    background: #fff;
    color: #0f0f0f;
  }
  .${PREFIX$4}-panel.${PREFIX$4}-dark {
    background: #0f0f0f;
    color: #f1f1f1;
  }
  .${PREFIX$4}-panel.${PREFIX$4}-dragging {
    z-index: 9999;
    box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.2);
  }
  .${PREFIX$4}-panel.${PREFIX$4}-settling {
    transition: transform 200ms ease-out;
    pointer-events: none;
  }
  html:has(.${PREFIX$4}-panel:not(.${PREFIX$4}-dragging)) ${MOBILE_BELOW_PLAYER_SELECTOR} { visibility: hidden !important; }
  .${PREFIX$4}-handle {
    display: flex;
    align-items: center;
    justify-content: center;
    height: ${HANDLE_HEIGHT}px;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .${PREFIX$4}-handle::before {
    content: '';
    width: 40px;
    height: 4px;
    border-radius: 2px;
    background: currentColor;
    opacity: 0.3;
  }
  .${PREFIX$4}-panel iframe {
    display: block;
    width: 100%;
    height: calc(100% - ${HANDLE_HEIGHT}px);
    border: 0;
  }
  .${PREFIX$4}-panel button {
    position: absolute;
    top: 28px;
    right: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 8px;
    border: 0;
    background: none;
    color: inherit;
  }
  .${PREFIX$4}-panel.${PREFIX$4}-ready button { display: none; }
`;
	var addStyles$4 = () => addStyle(STYLE_ID$4, css$4);
	var removeStyles$3 = () => removeStyle(STYLE_ID$4);
	var RETRY_DELAY = 5e3;
	var MAX_REQUESTS = 3;
	function start$3() {
		if (!isMobileSite()) return () => {};
		const controller = new AbortController();
		const { signal } = controller;
		let videoId = null;
		let chat = null;
		let waiting = false;
		let requests = 0;
		let request = null;
		let timer = 0;
		let button = null;
		let closePanel = null;
		let observing = false;
		const close = () => {
			closePanel?.();
			closePanel = null;
		};
		const reset = () => {
			close();
			request?.abort();
			request = null;
			clearTimeout(timer);
			button?.remove();
			button = null;
			chat = null;
			requests = 0;
		};
		const placeButton = () => {
			const info = findMobileVideoInfo();
			if (!info) return;
			if (!button) {
				addStyles$4();
				button = document.createElement("button");
				button.type = "button";
				button.className = `${PREFIX$4}-open`;
				button.textContent = chat.replay ? "채팅 다시보기" : "실시간 채팅";
				button.addEventListener("click", () => {
					if (!closePanel) closePanel = openPanel(chat, button.textContent, close);
				});
			}
			button.classList.toggle(`${PREFIX$4}-dark`, isDarkPage());
			if (info.nextElementSibling !== button) info.after(button);
		};
		const askForChat = async () => {
			waiting = false;
			requests += 1;
			const own = new AbortController();
			request = own;
			try {
				const found = await requestChat(videoId, own.signal);
				if (own.signal.aborted) return;
				chat = found;
				check();
			} catch {
				if (own.signal.aborted || requests >= MAX_REQUESTS) return;
				timer = setTimeout(askForChat, RETRY_DELAY);
			}
		};
		const observer = new MutationObserver(() => check());
		const observeWhileNeeded = () => {
			const needed = waiting || Boolean(chat);
			if (needed === observing) return;
			observing = needed;
			if (needed) observer.observe(document, {
				childList: true,
				subtree: true
			});
			else observer.disconnect();
		};
		function check() {
			const next = videoPageId();
			if (next !== videoId) {
				reset();
				videoId = next;
				waiting = Boolean(next);
			}
			if (waiting && canRequestChat()) askForChat();
			if (chat) placeButton();
			observeWhileNeeded();
		}
		for (const type of [
			"state-navigatestart",
			"state-navigateend",
			"popstate"
		]) window.addEventListener(type, check, { signal });
		window.navigation?.addEventListener("currententrychange", check, { signal });
		for (const type of [
			"loadstart",
			"loadedmetadata",
			"playing"
		]) document.addEventListener(type, check, {
			capture: true,
			signal
		});
		check();
		return () => {
			controller.abort();
			observer.disconnect();
			reset();
			removeStyles$3();
		};
	}
	var mobile_chat_default = {
		id: "mobile-chat",
		start: start$3,
		startInChat
	};
	var LIST = null;
	function createGaps() {
		const handled = new Set();
		const pending = new Set();
		const upcoming = new Map();
		const loaded = new Map();
		const outdated = new Set();
		return {
			sent(token) {
				pending.add(token);
			},
			received(token, comments) {
				pending.delete(token);
				for (const id of comments) handled.add(id);
			},
			failed(token) {
				pending.delete(token);
				for (const [thread, last] of loaded) if (last === token) loaded.delete(thread);
			},
			follow(cursors) {
				const shown = new Set(cursors.map((cursor) => cursor.token));
				for (const [token, thread] of upcoming) {
					if (shown.has(token)) continue;
					upcoming.delete(token);
					if (!outdated.delete(token)) loaded.set(thread, token);
				}
				for (const { token, thread } of cursors) upcoming.set(token, thread);
			},
			loading(token, thread) {
				loaded.set(thread, token);
			},
			reloading(token) {
				for (const [old, thread] of upcoming) if (thread === LIST) outdated.add(old);
				loaded.set(LIST, token);
			},
			take(comments) {
				const tokens = new Set();
				for (const { id, thread } of comments) {
					const token = loaded.get(thread);
					if (!token || pending.has(token) || handled.has(id)) continue;
					tokens.add(token);
				}
				for (const [thread, token] of loaded) if (tokens.has(token)) loaded.delete(thread);
				return tokens;
			},
			settle(comments) {
				if (pending.size) return;
				loaded.delete(LIST);
				for (const { id } of comments) handled.add(id);
			},
			clear() {
				for (const state of [
					handled,
					pending,
					upcoming,
					loaded,
					outdated
				]) state.clear();
			}
		};
	}
	var PREFIX$3 = "tubekit-mobile-comment-extras";
	var HEIGHT = 128;
	var MAX_WIDTH = 228;
	function sizeOf(ratio) {
		const width = Math.min(HEIGHT * ratio, MAX_WIDTH);
		return {
			width: Math.round(width),
			height: Math.round(width / ratio)
		};
	}
	function createGif(gif, onError) {
		const { width, height } = sizeOf(gif.ratio);
		const image = document.createElement("img");
		image.className = `${PREFIX$3}-gif`;
		image.alt = gif.label;
		image.width = width;
		image.height = height;
		image.loading = "lazy";
		image.decoding = "async";
		image.addEventListener("error", () => {
			image.remove();
			onError();
		});
		image.src = gif.url;
		return {
			place(gifNotice, beforeMove) {
				if (image.previousSibling === gifNotice) return;
				beforeMove();
				gifNotice.after(image);
			},
			remove() {
				image.remove();
			}
		};
	}
	function browserKeepsPlace() {
		return typeof CSS !== "undefined" && CSS.supports("overflow-anchor", "auto");
	}
	function keepReadingPlace(scroller, items, change) {
		let held = false;
		let reading = null;
		let before = 0;
		const topOf = (item) => item.getBoundingClientRect().top;
		change(() => {
			if (held) return;
			held = true;
			if (browserKeepsPlace() || !scroller.scrollTop) return;
			const top = topOf(scroller);
			reading = items.find((item) => item.getBoundingClientRect().bottom > top);
			if (reading) before = topOf(reading);
		});
		if (!reading) return;
		const moved = topOf(reading) - before;
		if (moved) scroller.scrollTop += moved;
	}
	function holdPlace(scroller, wanted, change) {
		if (!scroller) {
			change();
			return;
		}
		const view = scroller.getBoundingClientRect();
		const shows = (node) => {
			const { top, bottom, height } = node.getBoundingClientRect();
			return height > 0 && bottom > view.top && top < view.bottom;
		};
		const topOf = (node) => node.getBoundingClientRect().top;
		const reading = wanted?.isConnected && shows(wanted) ? wanted : findMobileCommentItems().filter(shows).reduce((first, item) => !first || topOf(item) < topOf(first) ? item : first, null);
		const before = reading && topOf(reading);
		const browserAnchor = scroller.style.overflowAnchor;
		scroller.style.overflowAnchor = "none";
		change();
		const moved = reading?.getClientRects().length ? topOf(reading) - before : 0;
		if (moved) scroller.scrollTop += moved;
		scroller.style.overflowAnchor = browserAnchor;
	}
	var STYLE_ID$3 = `${PREFIX$3}-styles`;
	var css$3 = `
  .${MOBILE_COMMENT_GIF_NOTICE_CLASS}:has(+ .${PREFIX$3}-gif),
  .${MOBILE_COMMENT_TEXT_CLASS}:has(+ .${PREFIX$3}-translated) { display: none; }
  .${PREFIX$3}-gif {
    display: block;
    margin: 8px 0;
    border-radius: 8px;
    object-fit: cover;
  }
  .${PREFIX$3}-translate {
    display: block;
    margin: 0 0 -4px;
    padding: 6px 16px 6px 0;
    border: 0;
    background: none;
    color: inherit;
    opacity: 0.66;
    font: 500 14px/20px Roboto, Arial, sans-serif;
    text-align: left;
  }
`;
	var addStyles$3 = () => addStyle(STYLE_ID$3, css$3);
	var removeStyles$2 = () => removeStyle(STYLE_ID$3);
	var LOADING_LABEL = "번역 중...";
	var ORIGINAL_LABEL = "원본 보기(Google 번역 제공)";
	function createLink(text, { url, command }) {
		const link = document.createElement("a");
		link.className = MOBILE_LINK_CLASS;
		link.href = url;
		link.textContent = text;
		const inYoutube = command && url.startsWith("/");
		if (!inYoutube) link.target = "_blank";
		link.addEventListener("click", (event) => {
			event.stopPropagation();
			if (!inYoutube) return;
			event.preventDefault();
			runMobileCommand(command);
		});
		return link;
	}
	function createText({ text, links }) {
		const body = document.createElement("p");
		body.className = `${MOBILE_COMMENT_TEXT_CLASS} ${PREFIX$3}-translated`;
		let at = 0;
		for (const link of links) {
			if (link.start < at) continue;
			body.append(text.slice(at, link.start), createLink(text.slice(link.start, link.end), link));
			at = link.end;
		}
		body.append(text.slice(at));
		return body;
	}
	function createTranslation(translation, source) {
		let original = null;
		let translated = null;
		let loading = false;
		let removed = false;
		const button = document.createElement("button");
		button.type = "button";
		button.className = `${PREFIX$3}-translate`;
		const showLabel = () => {
			button.textContent = loading ? LOADING_LABEL : translated ? ORIGINAL_LABEL : translation.label;
		};
		const showOriginal = () => {
			translated?.remove();
			translated = null;
		};
		const showTranslated = () => {
			translated = createText(translation.result);
			original.after(translated);
		};
		const translate = async () => {
			loading = true;
			const result = await requestCommentTranslation(translation.action).catch(() => null);
			loading = false;
			if (result) translation.result = {
				...result,
				source
			};
			if (removed) return;
			if (result) showTranslated();
			showLabel();
		};
		button.addEventListener("click", (event) => {
			event.stopPropagation();
			if (loading) return;
			if (translated) showOriginal();
			else if (translation.result?.source === source) showTranslated();
			else translate();
			showLabel();
		});
		showLabel();
		return {
			place({ text, details }, beforeMove) {
				original = text;
				if (translated && translated.previousSibling !== original) {
					beforeMove();
					original.after(translated);
				}
				if (button.nextSibling !== details) {
					beforeMove();
					details.before(button);
				}
			},
			remove() {
				removed = true;
				showOriginal();
				button.remove();
			}
		};
	}
	var FOLLOW_FOR$1 = 1e3;
	var RETRY_DELAYS = [300, 1500];
	async function requestWithRetries(token, signal) {
		for (const delay of [...RETRY_DELAYS, null]) {
			const extras = await requestCommentExtras(token, signal).catch(() => null);
			if (extras || signal.aborted || delay === null) return extras;
			await new Promise((resolve) => setTimeout(resolve, delay));
			if (signal.aborted) return null;
		}
	}
	function createAttachments() {
		const gifs = new Map();
		const translations = new Map();
		const attached = new Map();
		const gaps = createGaps();
		const listening = new AbortController();
		let requested = new WeakMap();
		let requests = new AbortController();
		let answer = null;
		let frame = 0;
		let followUntil = 0;
		const detach = (item) => {
			const { gif, translation } = attached.get(item);
			attached.delete(item);
			gif?.remove();
			translation?.remove();
		};
		const detachAll = () => {
			for (const item of [...attached.keys()]) detach(item);
		};
		const reset = () => {
			cancelAnimationFrame(frame);
			frame = 0;
			requests.abort();
			requests = new AbortController();
			requested = new WeakMap();
			detachAll();
			gaps.clear();
			gifs.clear();
			translations.clear();
			answer = null;
		};
		const attachGif = (parts, gif, notice, beforeMove) => {
			parts.gif ??= createGif(gif, () => {
				parts.gif = null;
				if (gifs.get(gif.id) === gif) gifs.delete(gif.id);
			});
			parts.gif.place(notice, beforeMove);
		};
		const attach = (item, comment, beforeMove) => {
			const known = attached.get(item);
			if (known && (known.id !== comment?.id || known.source !== comment.source)) {
				beforeMove();
				detach(item);
			}
			const gif = gifs.get(comment?.gifId);
			const translation = translations.get(comment?.id);
			if (!gif && !translation) return;
			const { text, gifNotice, details } = findMobileCommentParts(item);
			const parts = attached.get(item) ?? {
				id: comment.id,
				source: comment.source
			};
			attached.set(item, parts);
			if (gif && gifNotice) attachGif(parts, gif, gifNotice, beforeMove);
			if (translation && text && details) {
				parts.translation ??= createTranslation(translation, comment.source);
				parts.translation.place({
					text,
					details
				}, beforeMove);
			}
		};
		const attachAll = (scroller, items, comments) => {
			if (!attached.size && !gifs.size && !translations.size) return;
			keepReadingPlace(scroller, items, (beforeMove) => {
				const latest = mobileCommentsAnswer();
				if (latest !== answer) {
					if (attached.size) beforeMove();
					detachAll();
					answer = latest;
				}
				for (const item of [...attached.keys()]) if (!item.isConnected) detach(item);
				for (const [index, item] of items.entries()) attach(item, comments[index], beforeMove);
			});
		};
		const request = async (token) => {
			const { signal } = requests;
			gaps.sent(token);
			const extras = await requestWithRetries(token, signal);
			if (signal.aborted) return;
			follow();
			if (!extras) {
				gaps.failed(token);
				return;
			}
			gaps.received(token, extras.comments);
			for (const gif of extras.gifs) gifs.set(gif.id, gif);
			for (const next of extras.translations) translations.set(next.id, Object.assign(translations.get(next.id) ?? {}, next));
		};
		const requestUpcoming = () => {
			const cursors = upcomingMobileCommentCursors();
			gaps.follow(cursors);
			for (const { holder, token } of cursors) {
				if (requested.get(holder) === token) continue;
				requested.set(holder, token);
				request(token);
			}
		};
		const update = () => {
			frame = 0;
			const comments = findMobileComments();
			if (!comments) return;
			addStyles$3();
			requestUpcoming();
			const items = findMobileCommentItems();
			const read = items.map(readMobileComment);
			const shown = read.filter(Boolean);
			attachAll(comments.scroller, items, read);
			for (const token of gaps.take(shown)) request(token);
			if (performance.now() < followUntil) frame = requestAnimationFrame(update);
			else gaps.settle(shown);
		};
		const follow = () => {
			followUntil = performance.now() + FOLLOW_FOR$1;
			frame ||= requestAnimationFrame(update);
		};
		document.addEventListener("click", (event) => {
			const cursor = videoPageId() && pressedMobileCommentCursor(event);
			if (!cursor) return;
			gaps.loading(cursor.token, cursor.thread);
			request(cursor.token);
		}, {
			capture: true,
			signal: listening.signal
		});
		return {
			reload(token) {
				gaps.reloading(token);
				request(token);
			},
			reset,
			update({ touched }) {
				if (touched) follow();
			},
			stop() {
				listening.abort();
				reset();
				removeStyles$2();
			}
		};
	}
	var PREFIX$2 = `${PREFIX$3}-replies`;
	var MESSAGE_KEY = PREFIX$2;
	var READY = "ready";
	function startInBlankPage() {
		const controller = new AbortController();
		const { signal } = controller;
		const tell = (message) => window.parent.postMessage({ [MESSAGE_KEY]: message }, MOBILE_ORIGIN);
		window.addEventListener("message", async (event) => {
			if (event.origin !== "https://m.youtube.com" || event.source !== window.parent) return;
			const videoId = event.data?.[MESSAGE_KEY]?.videoId;
			if (!videoId) return;
			const setup = await readDesktopSetup(videoId, signal).catch(() => null);
			if (!signal.aborted) tell({ setup });
		}, { signal });
		tell(READY);
		return () => controller.abort();
	}
	var GIVE_UP$1 = 1e4;
	function askBlankPage(videoId, signal) {
		return new Promise((resolve) => {
			const page = document.createElement("iframe");
			const own = new AbortController();
			const finish = (setup) => {
				clearTimeout(timer);
				own.abort();
				page.remove();
				resolve(setup);
			};
			const timer = setTimeout(finish, GIVE_UP$1, null);
			signal.addEventListener("abort", () => finish(null), { signal: own.signal });
			window.addEventListener("message", (event) => {
				if (event.origin !== "https://www.youtube.com" || event.source !== page.contentWindow) return;
				const message = event.data?.[MESSAGE_KEY];
				if (message === "ready") page.contentWindow.postMessage({ [MESSAGE_KEY]: { videoId } }, DESKTOP_ORIGIN);
				else if (message) finish(typeof message.setup === "string" ? message.setup : null);
			}, { signal: own.signal });
			page.hidden = true;
			page.src = DESKTOP_BLANK_ADDRESS;
			document.body.append(page);
		});
	}
	function createDesktopSetup(signal) {
		let asked = null;
		return {
			asked: () => Boolean(asked),
			get(videoId) {
				asked ??= askBlankPage(videoId, signal);
				return asked;
			},
			forget() {
				asked = null;
			}
		};
	}
	var byTime = (a, b) => a < b ? -1 : 1;
	function ancestors(parents, id) {
		const line = [];
		for (let at = parents.get(id) ?? null; at && !line.includes(at); at = parents.get(at) ?? null) line.unshift(at);
		return line;
	}
	function repliesUnder(parents, root) {
		return [...parents.keys()].filter((id) => ancestors(parents, id).includes(root)).sort(byTime);
	}
	function arrange({ shown, parents, hasMore, hasRest }) {
		const visible = new Set(shown);
		const groups = new Map();
		for (const id of [...shown].sort(byTime)) {
			const line = ancestors(parents, id).filter((at) => visible.has(at));
			const parent = line[1] ?? line.at(-1) ?? null;
			groups.set(parent, [...groups.get(parent) ?? [], id]);
		}
		const spots = [];
		const visit = (parent, depth, lines) => {
			const entries = (groups.get(parent) ?? []).map((id) => ({
				kind: "reply",
				id
			}));
			if (parent ? hasMore(parent) : hasRest) entries.push({
				kind: "more",
				id: parent
			});
			for (const [index, entry] of entries.entries()) {
				const last = index === entries.length - 1;
				const spot = {
					...entry,
					depth,
					last,
					lines,
					parent: false
				};
				spots.push(spot);
				if (entry.kind === "more" || depth === 2) continue;
				const before = spots.length;
				visit(entry.id, depth + 1, [...lines, !last]);
				spot.parent = spots.length > before;
			}
		};
		visit(null, 0, []);
		return spots;
	}
	var LINE_CLASS = `${PREFIX$2}-line`;
	var ICON_SIZE = 26;
	var ICON_CENTER = ICON_SIZE / 2;
	var COMMENT_LINE = -26;
	var GAP$1 = 2;
	var column = (level, depth) => (level ? (level - 1) * 22 + ICON_CENTER : COMMENT_LINE) - depth * 22;
	function iconTop(node) {
		const icon = findMobileCommentIcon(node)?.getBoundingClientRect();
		return icon?.height ? icon.top - node.getBoundingClientRect().top : 5;
	}
	function eraseLines(node) {
		for (const line of node.querySelectorAll(`:scope > .${LINE_CLASS}`)) line.remove();
	}
	function drawLine(node, style) {
		const line = document.createElement("span");
		line.className = LINE_CLASS;
		Object.assign(line.style, style);
		node.append(line);
	}
	function drawLines(spots) {
		const tops = spots.map(({ node }) => iconTop(node));
		for (const [index, { node, depth, last, lines, parent }] of spots.entries()) {
			eraseLines(node);
			const down = (left, top = 0) => drawLine(node, {
				left: `${left}px`,
				top: `${top}px`,
				bottom: "0px",
				borderLeftWidth: "1.5px"
			});
			for (const [level, goesOn] of lines.entries()) if (goesOn) down(column(level, depth));
			const left = column(depth, depth);
			drawLine(node, {
				left: `${left}px`,
				top: "0px",
				width: `${-left - GAP$1}px`,
				height: `${tops[index] + ICON_CENTER}px`,
				borderLeftWidth: "1.5px",
				borderBottomWidth: "1.5px",
				borderBottomLeftRadius: "10px"
			});
			if (!last) down(left);
			if (parent) down(ICON_CENTER, tops[index] + ICON_SIZE + GAP$1);
		}
	}
	var LIST_CLASS = `${PREFIX$2}-list`;
	var HIDDEN_CLASS = `${PREFIX$2}-hidden`;
	var BATCH$1 = 10;
	var SEARCH_BATCH = 200;
	var MAX_SEARCHES = 3;
	var GIVE_UP = 1e4;
	var NEXT_SEARCH_DELAY = 100;
	var REST = null;
	var AT_END = "100000";
	var isVisible = (node) => node.getClientRects().length > 0;
	function lowest(nodes) {
		const top = (node) => node.getBoundingClientRect().top;
		return nodes.filter(isVisible).reduce((low, node) => !low || top(node) > top(low) ? node : low, null);
	}
	function createReplyList(box, thread, { onChange }) {
		const seen = new Set();
		const held = new Set();
		const buttons = new Map();
		let first = null;
		let parents = null;
		let search = null;
		let anchor = null;
		let drawn = "";
		const stopSearch = () => {
			clearTimeout(search?.timer);
			clearTimeout(search?.next);
			search = null;
		};
		const endSearch = () => {
			stopSearch();
			onChange();
		};
		const release = (ids) => {
			const next = ids.filter((id) => held.has(id)).slice(0, BATCH$1);
			for (const id of next) held.delete(id);
			return next.length > 0;
		};
		const askSearchBatch = () => {
			search.tries += 1;
			if (search.tries > MAX_SEARCHES || !pressMobileReplies(box, SEARCH_BATCH)) endSearch();
		};
		const openConversation = (root) => {
			if (search) return;
			if (release(repliesUnder(parents, root))) {
				onChange();
				return;
			}
			search = {
				root,
				tries: 0,
				next: 0,
				timer: setTimeout(endSearch, GIVE_UP)
			};
			onChange();
			askSearchBatch();
		};
		const openRest = () => {
			anchor = lowest(readMobileReplies(box).items);
			release([...held].sort(byTime));
			onChange();
		};
		const buttonFor = (id) => {
			let holder = buttons.get(id);
			if (!holder) {
				holder = document.createElement("div");
				holder.className = `${PREFIX$2}-more`;
				const button = document.createElement("button");
				button.type = "button";
				button.addEventListener("click", (event) => {
					event.stopPropagation();
					if (id === REST) openRest();
					else openConversation(id);
				});
				holder.append(button);
				buttons.set(id, holder);
			}
			const label = search && search.root === id ? "불러오는 중..." : "답글 더보기";
			if (holder.firstChild.textContent !== label) holder.firstChild.textContent = label;
			if (holder.parentNode !== box) box.append(holder);
			return holder;
		};
		const takeNew = (present) => {
			const fresh = [...present.keys()].filter((id) => !seen.has(id));
			for (const id of fresh) seen.add(id);
			if (!search || !fresh.length) return;
			for (const id of fresh) held.add(id);
			if (release(repliesUnder(parents, search.root))) endSearch();
			else search.next = setTimeout(askSearchBatch, NEXT_SEARCH_DELAY);
		};
		const draw = (present, more) => {
			const newest = [...present.keys()].sort(byTime).at(-1);
			const waits = (id) => held.has(id) || Boolean(more) && !present.has(id) && id > newest;
			const plan = arrange({
				shown: [...present.keys()].filter((id) => !held.has(id)),
				parents,
				hasMore: (id) => repliesUnder(parents, id).some(waits),
				hasRest: !search && (held.size > 0 || Boolean(more))
			});
			const usesNative = (spot) => spot.kind === "more" && spot.id === REST && !held.size;
			const wanted = new Set(plan.filter((spot) => spot.kind === "more" && !usesNative(spot)).map((spot) => spot.id));
			for (const [id, holder] of buttons) {
				if (wanted.has(id)) continue;
				holder.remove();
				buttons.delete(id);
			}
			const spots = plan.map((spot) => ({
				...spot,
				node: spot.kind === "reply" ? present.get(spot.id) : usesNative(spot) ? more : buttonFor(spot.id)
			}));
			box.classList.add(LIST_CLASS);
			for (const [id, item] of present) item.classList.toggle(HIDDEN_CLASS, held.has(id));
			if (more) {
				more.classList.toggle(HIDDEN_CLASS, Boolean(search) || held.size > 0);
				more.style.order = AT_END;
			}
			for (const [index, { node, depth }] of spots.entries()) {
				node.style.order = String(index + 1);
				node.style.marginLeft = `${depth * 22}px`;
			}
			drawLines(spots);
		};
		return {
			thread,
			searching: () => Boolean(search),
			firstCursor: () => first,
			remember(cursor) {
				first ??= cursor;
			},
			anchorToEnd() {
				anchor = lowest(readMobileReplies(box).items);
			},
			update(nextParents, scroller, settling) {
				parents = nextParents;
				const { items, more } = readMobileReplies(box);
				const present = new Map();
				for (const item of items) {
					const id = mobileCommentId(item);
					if (id) present.set(id, item);
					else {
						item.classList.toggle(HIDDEN_CLASS, settling);
						item.style.order = AT_END;
					}
				}
				if (!present.size || settling && present.size < items.length) return [];
				takeNew(present);
				const state = [
					[...present.keys()],
					[...held],
					parents.size,
					search?.root,
					Boolean(more)
				].join("|");
				if (state !== drawn) {
					drawn = state;
					holdPlace(scroller, anchor, () => draw(present, more));
					anchor = null;
				}
				return [...present.keys()];
			},
			remove() {
				stopSearch();
				for (const holder of buttons.values()) holder.remove();
				buttons.clear();
				box.classList.remove(LIST_CLASS);
				const { items, more } = readMobileReplies(box);
				for (const node of more ? [...items, more] : items) {
					eraseLines(node);
					node.classList.remove(HIDDEN_CLASS);
					node.style.order = "";
					node.style.marginLeft = "";
				}
			}
		};
	}
	var MAX_PAGES = 4;
	function createRelations({ setup, onChange }) {
		const threads = new Map();
		let requests = new AbortController();
		const request = async (token, videoId, signal) => {
			for (const again of [false, true]) {
				if (again) setup.forget();
				const value = await setup.get(videoId);
				if (signal.aborted) return null;
				if (!value) continue;
				for (const loggedIn of [false, true]) {
					const answer = await requestReplyParents(token, value, {
						loggedIn,
						signal
					}).catch(() => null);
					if (answer || signal.aborted) return answer;
				}
			}
			return null;
		};
		const load = async (thread, token) => {
			const { signal } = requests;
			thread.busy = true;
			const answer = await request(token, thread.videoId, signal);
			if (signal.aborted) return;
			thread.busy = false;
			if (answer) {
				thread.parents ??= new Map();
				for (const [id, parent] of answer.parents) thread.parents.set(id, parent);
				thread.next = answer.next;
				thread.pages += 1;
			} else {
				thread.next = null;
				thread.failed = true;
			}
			onChange();
		};
		return {
			parents: (id) => threads.get(id)?.parents ?? null,
			ask(id, token, videoId, { retry = false } = {}) {
				const known = threads.get(id);
				if (known && (known.parents || known.busy || !retry)) return;
				const thread = {
					token,
					videoId,
					parents: null,
					next: null,
					busy: false,
					failed: false,
					pages: 0,
					unknown: new Set()
				};
				threads.set(id, thread);
				load(thread, token);
			},
			find(id, replies) {
				const thread = threads.get(id);
				if (!thread?.parents || thread.busy || thread.failed) return;
				const missing = replies.filter((reply) => !thread.parents.has(reply));
				if (!missing.length) return;
				if (thread.next && thread.pages < MAX_PAGES) {
					load(thread, thread.next);
					return;
				}
				const fresh = missing.filter((reply) => !thread.unknown.has(reply));
				if (!fresh.length) return;
				for (const reply of fresh) thread.unknown.add(reply);
				load(thread, thread.token);
			},
			clear() {
				requests.abort();
				requests = new AbortController();
				threads.clear();
			}
		};
	}
	var STYLE_ID$2 = `${PREFIX$2}-styles`;
	var css$2 = `
  .${PREFIX$2}-list { display: flex !important; flex-direction: column; }
  .${PREFIX$2}-list > * { flex: none; position: relative; }
  .${PREFIX$2}-list > .${PREFIX$2}-hidden { display: none !important; }
  .${PREFIX$2}-line {
    position: absolute;
    box-sizing: border-box;
    border: 0 solid rgba(128, 128, 128, 0.4);
    pointer-events: none;
  }
  .${PREFIX$2}-more > button {
    display: block;
    padding: 8px 16px 8px 0;
    border: 0;
    background: none;
    color: inherit;
    font: 500 14px/20px Roboto, Arial, sans-serif;
  }
`;
	var addStyles$2 = () => addStyle(STYLE_ID$2, css$2);
	var removeStyles$1 = () => removeStyle(STYLE_ID$2);
	var FOLLOW_FOR = 1e3;
	var SETTLE_MARGIN = 50;
	var BATCH = 10;
	function createReplies() {
		const controller = new AbortController();
		const { signal } = controller;
		const setup = createDesktopSetup(signal);
		const relations = createRelations({
			setup,
			onChange: () => follow()
		});
		const lists = new Map();
		let scroller = null;
		let frame = 0;
		let followUntil = 0;
		const listOf = (box) => {
			const thread = mobileRepliesThread(box);
			if (!thread) return null;
			const known = lists.get(box);
			if (known?.thread === thread) return known;
			known?.remove();
			const list = createReplyList(box, thread, { onChange: () => follow() });
			lists.set(box, list);
			return list;
		};
		const updateBox = (box) => {
			const list = listOf(box);
			if (!list) return;
			const { items, cursor } = readMobileReplies(box);
			if (cursor) list.remember(cursor.token);
			if (!items.length || !list.firstCursor()) return;
			relations.ask(list.thread, list.firstCursor(), videoPageId());
			const parents = relations.parents(list.thread);
			if (!parents) return;
			const settling = performance.now() < followUntil - SETTLE_MARGIN;
			relations.find(list.thread, list.update(parents, scroller, settling));
		};
		const updateAll = () => {
			const boxes = findMobileReplyBoxes();
			for (const [box, list] of lists) {
				if (box.isConnected) continue;
				list.remove();
				lists.delete(box);
			}
			if (!boxes.length) return;
			addStyles$2();
			if (!setup.asked()) setup.get(videoPageId());
			for (const box of boxes) updateBox(box);
		};
		const run = () => {
			frame = 0;
			updateAll();
			if (performance.now() < followUntil) frame = requestAnimationFrame(run);
		};
		function follow() {
			followUntil = performance.now() + FOLLOW_FOR;
			frame ||= requestAnimationFrame(run);
		}
		window.addEventListener("click", (event) => {
			const pressed = videoPageId() && pressedMobileReplies(event);
			const list = pressed && listOf(pressed.box);
			if (!list) return;
			list.remember(pressed.cursor.token);
			if (!readMobileReplies(pressed.box).items.length) relations.ask(list.thread, list.firstCursor(), videoPageId(), { retry: true });
			else if (relations.parents(list.thread) && !list.searching()) {
				pressed.resize(BATCH);
				list.anchorToEnd();
			}
			follow();
		}, {
			capture: true,
			signal
		});
		const reset = () => {
			cancelAnimationFrame(frame);
			frame = 0;
			for (const list of lists.values()) list.remove();
			lists.clear();
			relations.clear();
			scroller = null;
		};
		return {
			reset,
			update({ comments, touched }) {
				scroller = comments?.scroller ?? null;
				if (!touched) return;
				follow();
				updateAll();
			},
			stop() {
				controller.abort();
				reset();
				removeStyles$1();
			}
		};
	}
	var PREFIX$1 = "tubekit-mobile-comment-extras-sort";
	var POPULAR = "popular";
	var NEWEST = "newest";
	var SORTS = [{
		id: POPULAR,
		label: "인기순",
		description: "추천 댓글 표시"
	}, {
		id: NEWEST,
		label: "최신순",
		description: "스팸 가능성이 있는 댓글을 포함하여 최근 댓글 표시"
	}];
	var GAP = 4;
	var EDGE = 12;
	function openMenu(button, selected, { onPick, onClose }) {
		const controller = new AbortController();
		const root = document.createElement("div");
		root.className = `${PREFIX$1}-backdrop`;
		root.classList.toggle(`${PREFIX$1}-dark`, isDarkPage());
		const menu = document.createElement("div");
		menu.className = `${PREFIX$1}-menu`;
		menu.setAttribute("role", "menu");
		for (const { id, label, description } of SORTS) {
			const item = document.createElement("button");
			item.type = "button";
			item.setAttribute("role", "menuitemradio");
			item.setAttribute("aria-checked", String(id === selected));
			const name = document.createElement("span");
			name.textContent = label;
			const detail = document.createElement("small");
			detail.textContent = description;
			item.append(name, detail);
			item.addEventListener("click", () => {
				onClose();
				onPick(id);
			});
			menu.append(item);
		}
		root.append(menu);
		root.addEventListener("click", (event) => {
			if (event.target === root) onClose();
		});
		window.addEventListener("resize", onClose, { signal: controller.signal });
		document.body.append(root);
		const { left, bottom } = button.getBoundingClientRect();
		menu.style.top = `${bottom + GAP}px`;
		menu.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - menu.offsetWidth - EDGE))}px`;
		button.setAttribute("aria-expanded", "true");
		return () => {
			controller.abort();
			button.setAttribute("aria-expanded", "false");
			root.remove();
		};
	}
	var SVG = "http://www.w3.org/2000/svg";
	function sortIcon() {
		const svg = document.createElementNS(SVG, "svg");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "16");
		svg.setAttribute("height", "16");
		svg.setAttribute("aria-hidden", "true");
		const path = document.createElementNS(SVG, "path");
		path.setAttribute("d", "M2 5.5h20M2 12h14M2 18.5h8");
		path.setAttribute("fill", "none");
		path.setAttribute("stroke", "currentColor");
		path.setAttribute("stroke-width", "1.5");
		svg.append(path);
		return svg;
	}
	var STYLE_ID$1 = `${PREFIX$1}-styles`;
	var LOADING_CLASS = `${PREFIX$1}-loading`;
	var css$1 = `
  .${PREFIX$1}-open {
    display: inline-flex;
    flex: none;
    align-items: baseline;
    gap: 4px;
    margin: -11px 0 -11px 8px;
    padding: 11px 8px;
    border: 0;
    background: none;
    color: #606060;
    font: 400 14px/18px Roboto, Arial, sans-serif;
  }
  .${PREFIX$1}-open.${PREFIX$1}-dark { color: #aaa; }
  .${PREFIX$1}-open svg { align-self: center; }
  .${PREFIX$1}-backdrop {
    position: fixed;
    inset: 0;
    z-index: 9999;
    touch-action: none;
  }
  .${PREFIX$1}-menu {
    position: absolute;
    box-sizing: border-box;
    max-width: calc(100vw - 24px);
    padding: 8px 0;
    border-radius: 12px;
    background: #fff;
    color: #0f0f0f;
    box-shadow: 0 4px 32px rgba(0, 0, 0, 0.1), 0 0 4px rgba(0, 0, 0, 0.15);
  }
  .${PREFIX$1}-menu button {
    display: block;
    width: 100%;
    padding: 12px 16px;
    border: 0;
    background: none;
    color: inherit;
    font: 400 14px/20px Roboto, Arial, sans-serif;
    text-align: left;
  }
  .${PREFIX$1}-menu button[aria-checked="true"] { background: rgba(0, 0, 0, 0.1); }
  .${PREFIX$1}-menu span { display: block; }
  .${PREFIX$1}-menu small {
    display: block;
    color: #606060;
    font-size: 12px;
    line-height: 18px;
  }
  .${PREFIX$1}-dark .${PREFIX$1}-menu {
    background: #282828;
    color: #f1f1f1;
  }
  .${PREFIX$1}-dark .${PREFIX$1}-menu button[aria-checked="true"] { background: rgba(255, 255, 255, 0.2); }
  .${PREFIX$1}-dark .${PREFIX$1}-menu small { color: #aaa; }
  html.${LOADING_CLASS} ${MOBILE_COMMENT_SELECTOR} { opacity: 0.25; }
`;
	var addStyles$1 = () => addStyle(STYLE_ID$1, css$1);
	var removeStyles = () => removeStyle(STYLE_ID$1);
	function showLoading(loading) {
		document.documentElement.classList.toggle(LOADING_CLASS, loading);
	}
	var CHECK_INTERVAL = 100;
	var GIVE_UP_AFTER = 100;
	var STOP_WATCHING_AFTER = 600;
	function createSorter(tokens, request, onReload) {
		let current = request;
		let shown = POPULAR;
		let wanted = POPULAR;
		let requested = null;
		let previous = null;
		let loading = false;
		let timer = 0;
		const want = (sort) => {
			wanted = sort;
			current.token = tokens[sort];
		};
		const stopLoading = () => {
			loading = false;
			showLoading(false);
		};
		const arrived = () => {
			const answer = mobileCommentsAnswer();
			return answer !== null && answer !== previous;
		};
		const finish = () => {
			if (!loading) want(requested);
			shown = requested;
			requested = null;
			stopLoading();
			const comments = findMobileComments();
			if (comments) comments.scroller.scrollTop = 0;
			if (wanted !== shown) load();
		};
		const giveUp = () => {
			stopLoading();
			want(shown);
		};
		const watch = (checks) => {
			timer = setTimeout(() => {
				if (arrived()) {
					finish();
					return;
				}
				if (checks === GIVE_UP_AFTER) giveUp();
				if (checks < STOP_WATCHING_AFTER) watch(checks + 1);
			}, CHECK_INTERVAL);
		};
		function load() {
			requested = wanted;
			previous = mobileCommentsAnswer();
			loading = true;
			showLoading(true);
			reloadMobileComments(tokens[wanted]);
			onReload(tokens[wanted]);
			clearTimeout(timer);
			watch(1);
		}
		const closed = () => {
			clearTimeout(timer);
			stopLoading();
			requested = null;
			shown = wanted;
		};
		return {
			get selected() {
				return wanted;
			},
			pick(sort) {
				if (sort === wanted) return;
				want(sort);
				if (!loading) load();
			},
			use(next) {
				if (next === current) return;
				current = next;
				want(wanted);
			},
			closed,
			stop() {
				closed();
				want(POPULAR);
			}
		};
	}
	function createSort({ onReload }) {
		let sorter = null;
		let openPanel = null;
		let button = null;
		let closeMenu = null;
		const dismissMenu = () => {
			closeMenu?.();
			closeMenu = null;
		};
		const leavePanel = () => {
			dismissMenu();
			button?.remove();
			button = null;
			openPanel = null;
			sorter?.closed();
		};
		const reset = () => {
			leavePanel();
			sorter?.stop();
			sorter = null;
		};
		const followRequest = (videoId) => {
			const request = findMobileCommentsRequest(videoId);
			if (!request) return;
			if (sorter) {
				sorter.use(request);
				return;
			}
			const newest = newestCommentsToken(request.token);
			if (newest) sorter = createSorter({
				[POPULAR]: request.token,
				[NEWEST]: newest
			}, request, onReload);
		};
		const createButton = () => {
			addStyles$1();
			button = document.createElement("button");
			button.type = "button";
			button.className = `${PREFIX$1}-open`;
			button.setAttribute("aria-haspopup", "menu");
			button.setAttribute("aria-expanded", "false");
			button.append(sortIcon(), "정렬 기준");
			button.addEventListener("click", () => {
				if (closeMenu) dismissMenu();
				else closeMenu = openMenu(button, sorter.selected, {
					onPick: sorter.pick,
					onClose: dismissMenu
				});
			});
		};
		const followPanel = (comments) => {
			if (openPanel && comments?.panel !== openPanel) leavePanel();
			if (!comments || !sorter) return;
			if (!openPanel) {
				if (!mobileCommentsLoaded()) return;
				openPanel = comments.panel;
				createButton();
			}
			button.classList.toggle(`${PREFIX$1}-dark`, isDarkPage());
			if (button.parentNode !== comments.title) comments.title.append(button);
		};
		return {
			reset,
			update({ videoId, comments }) {
				followRequest(videoId);
				followPanel(comments);
			},
			stop() {
				reset();
				removeStyles();
			}
		};
	}
	var NAVIGATION_EVENTS = [
		"state-navigatestart",
		"state-navigateend",
		"popstate"
	];
	function watchComments(parts) {
		const controller = new AbortController();
		const { signal } = controller;
		let videoId = null;
		let panel = null;
		const tell = (act) => {
			for (const part of parts) try {
				act(part);
			} catch (error) {
				console.error(error);
			}
		};
		const observer = new MutationObserver((records) => check(records));
		const changeVideo = (next) => {
			videoId = next;
			panel = null;
			tell((part) => part.reset());
			if (videoId) observer.observe(document, {
				childList: true,
				subtree: true
			});
			else observer.disconnect();
		};
		function check(records = []) {
			const next = videoPageId();
			if (next !== videoId) changeVideo(next);
			if (!videoId) return;
			const comments = findMobileComments();
			const opened = Boolean(comments) && comments.panel !== panel;
			panel = comments?.panel ?? null;
			const touched = opened || Boolean(panel) && records.some((record) => isInMobileComments(record.target));
			tell((part) => part.update({
				videoId,
				comments,
				touched
			}));
		}
		for (const type of NAVIGATION_EVENTS) window.addEventListener(type, () => check(), { signal });
		window.navigation?.addEventListener("currententrychange", () => check(), { signal });
		check();
		return () => {
			controller.abort();
			observer.disconnect();
			tell((part) => part.stop());
		};
	}
	function start$2() {
		if (!isMobileSite()) return () => {};
		const attachments = createAttachments();
		return watchComments([
			createSort({ onReload: attachments.reload }),
			attachments,
			createReplies()
		]);
	}
	var mobile_comment_extras_default = {
		id: "mobile-comment-extras",
		start: start$2,
		startInBlankPage
	};
	var SCRIPT_ID = "tubekit";
	function createBorrowedRegion({ pane, root, find, markerName, fallbackHome, yieldsToYouTubeMoves = false }) {
		let node = null;
		let marker = null;
		let home = null;
		const isOutsidePanel = (target) => Boolean(target?.isConnected) && !root.contains(target);
		function forgetMemory() {
			node = null;
			marker = null;
			home = null;
		}
		return {
			pane,
			get node() {
				return node;
			},
			contains(target) {
				return Boolean(node && target && node.contains(target));
			},
			take(watch, beforeMove) {
				const found = find(watch);
				if (!found) return null;
				if (node && node !== found && node.parentNode === pane) node.remove();
				if (!marker) {
					home = found.parentNode;
					marker = document.createComment(`${SCRIPT_ID}:${markerName}`);
					found.parentNode.insertBefore(marker, found);
				}
				beforeMove?.(found);
				pane.appendChild(found);
				node = found;
				return found;
			},
			replaced(watch) {
				const replacement = find(watch);
				return Boolean(replacement) || Boolean(node && node.parentNode !== pane);
			},
			forget() {
				if (node?.parentNode === pane) node.remove();
				marker?.remove();
				forgetMemory();
			},
			restore(watch, { videoId, before = null }) {
				const held = node;
				const homeMarker = marker;
				const homeParent = home;
				forgetMemory();
				if (!held || !watch?.isConnected || pageVideoId(watch) !== videoId) {
					homeMarker?.remove();
					return;
				}
				if (find(watch)) {
					homeMarker?.remove();
					return;
				}
				if (held.parentNode !== pane) {
					if (yieldsToYouTubeMoves && isOutsidePanel(held) && watch.contains(held)) {
						homeMarker?.remove();
						return;
					}
					if (isOutsidePanel(before) && watch.contains(before)) {
						before.before(held);
						homeMarker?.remove();
						return;
					}
				}
				if (homeMarker?.isConnected && watch.contains(homeMarker)) {
					homeMarker.replaceWith(held);
					return;
				}
				fallbackHome(watch, homeParent)?.appendChild(held);
				homeMarker?.remove();
			}
		};
	}
	function createCommentsRegion(pane, root) {
		return createBorrowedRegion({
			pane,
			root,
			find: (watch) => findNativeComments(watch, `#${SCRIPT_ID}-root`),
			markerName: "comments-home",
			fallbackHome: (watch, home) => home?.isConnected && watch.contains(home) ? home : findCommentsHome(watch)
		});
	}
	function createRelatedRegion(pane, root) {
		return createBorrowedRegion({
			pane,
			root,
			find: findNativeRelated,
			markerName: "related-home",
			fallbackHome: findSecondaryInner,
			yieldsToYouTubeMoves: true
		});
	}
	function createVideoPreviewRegion(pane) {
		let node = null;
		let marker = null;
		let home = null;
		let ownMoveNode = null;
		let ownMoveMarker = null;
		function forgetMemory() {
			node = null;
			marker = null;
			home = null;
		}
		function markOwnMove(movedNode, movedMarker) {
			ownMoveNode = movedNode;
			ownMoveMarker = movedMarker;
			queueMicrotask(() => {
				if (ownMoveNode === movedNode) ownMoveNode = null;
				if (ownMoveMarker === movedMarker) ownMoveMarker = null;
			});
		}
		return {
			contains(target) {
				return Boolean(node && target && node.contains(target));
			},
			isOwnMove(record) {
				if (record.type !== "childList" || !ownMoveNode && !ownMoveMarker) return false;
				const nodes = [...record.addedNodes, ...record.removedNodes];
				return nodes.length > 0 && nodes.every((item) => item === ownMoveNode || item === ownMoveMarker);
			},
			take() {
				if (!supportsVideoPreviewAnchoring()) return null;
				const found = findVideoPreview();
				if (!found) return node && node.parentNode === pane ? node : null;
				if (node && node !== found && node.parentNode === pane) node.remove();
				const needsMarker = !marker?.isConnected;
				const moveMarker = needsMarker ? document.createComment(`${SCRIPT_ID}:video-preview-home`) : marker;
				markOwnMove(found, moveMarker);
				if (needsMarker) {
					home = found.parentNode;
					marker = moveMarker;
					found.parentNode.insertBefore(marker, found);
				}
				pane.appendChild(found);
				node = found;
				return found;
			},
			restore() {
				const held = node;
				const homeMarker = marker;
				const homeParent = home;
				forgetMemory();
				if (!held) {
					homeMarker?.remove();
					return;
				}
				const replacement = findVideoPreview();
				if (replacement) {
					markOwnMove(held, homeMarker);
					if (held !== replacement && held.parentNode === pane) held.remove();
					homeMarker?.remove();
					return;
				}
				if (held.parentNode !== pane) {
					markOwnMove(null, homeMarker);
					homeMarker?.remove();
					return;
				}
				markOwnMove(held, homeMarker);
				if (homeMarker?.isConnected) {
					homeMarker.replaceWith(held);
					return;
				}
				homeMarker?.remove();
				(homeParent?.isConnected ? homeParent : findApp())?.appendChild(held);
			}
		};
	}
	var COMMENTS_CHECK_MS = 250;
	function createCommentsFollower({ region, watch }) {
		let disposed = false;
		let findTimer = 0;
		const frames = new Set();
		function nextFrame(callback) {
			const frame = requestAnimationFrame(() => {
				frames.delete(frame);
				if (!disposed) callback();
			});
			frames.add(frame);
		}
		function adopt() {
			if (disposed || !region.pane.isConnected) return true;
			if (region.node) return true;
			if (!region.take(watch)) return false;
			nextFrame(() => {
				region.pane.dispatchEvent(new Event("scroll"));
				window.dispatchEvent(new Event("scroll"));
			});
			return true;
		}
		function wait() {
			window.clearTimeout(findTimer);
			if (adopt()) return;
			findTimer = window.setTimeout(wait, COMMENTS_CHECK_MS);
		}
		return {
			start() {
				wait();
			},
			refresh() {
				if (disposed || !region.replaced(watch)) return;
				region.forget();
				wait();
			},
			dispose() {
				disposed = true;
				window.clearTimeout(findTimer);
				frames.forEach((frame) => cancelAnimationFrame(frame));
				frames.clear();
			}
		};
	}
	var ACTIVE_CLASS = `${SCRIPT_ID}-active`;
	var HELD_CLASS = `${SCRIPT_ID}-suspended`;
	var SHOWN_SCOPE = `html.${ACTIVE_CLASS}:not(.${HELD_CLASS})`;
	var HELD_STYLES = `#${SCRIPT_ID}-root[data-suspended='true'] {
      display: none !important;
    }`;
	var RELEASED = "released";
	var SHOWN = "shown";
	var HELD = "held";
	var initialLifecycle = Object.freeze({
		phase: RELEASED,
		rememberedTab: null
	});
	var effect = (type, fields = {}) => ({
		type,
		...fields
	});
	function keepsPanel(observation) {
		if (observation.wrongGeneration || observation.brokenRoot || observation.gone) return false;
		return observation.fullscreen || observation.twoColumn || observation.leaving;
	}
	function step(state, observation) {
		const effects = [];
		let { phase, rememberedTab } = state;
		if (phase !== "released" && !keepsPanel(observation)) {
			effects.push(effect("teardown"));
			phase = RELEASED;
			rememberedTab = observation.currentTab ?? null;
		}
		if (rememberedTab && rememberedTab.videoId !== observation.videoId) rememberedTab = null;
		if (phase === "released") {
			if (!observation.twoColumn || !observation.pageFollowsUrl) return {
				state: {
					phase,
					rememberedTab
				},
				effects
			};
			effects.push(effect("mount", { tab: rememberedTab?.tab ?? "comments" }));
			phase = SHOWN;
		}
		const held = Boolean(observation.fullscreen || observation.youtubePanel);
		if (phase === "shown" && held) {
			effects.push(effect("saveScroll"), effect("hide"));
			phase = HELD;
		} else if (phase === "held" && !held) {
			effects.push(effect("unhide"), effect("restoreTab"));
			phase = SHOWN;
		}
		return {
			state: {
				phase,
				rememberedTab
			},
			effects
		};
	}
	function mountFailed(state) {
		return {
			...state,
			phase: RELEASED
		};
	}
	var initialPanelSelection = Object.freeze({
		known: [],
		selected: null,
		previous: null
	});
	function nextPanelSelection(state, panels, requested = null) {
		if (panels.length === 0) return initialPanelSelection;
		const opened = panels.filter((panel) => !state.known.includes(panel));
		const alive = (panel) => panels.includes(panel) ? panel : null;
		let selected = alive(state.selected);
		let previous = alive(state.previous);
		if (requested && panels.includes(requested)) selected = requested;
		else if (opened.length > 0 && state.known.length > 0) selected = opened[0];
		else if (!selected) selected = previous || panels[0];
		if (selected !== state.selected) previous = alive(state.selected);
		if (!selected || previous === selected) previous = null;
		return {
			known: panels,
			selected,
			previous
		};
	}
	var FILL_CLASS = `${SCRIPT_ID}-youtube-panels`;
	var PANEL_ATTRIBUTE = `data-${SCRIPT_ID}-panel`;
	var YOUTUBE_TABS_ID = `${SCRIPT_ID}-youtube-tabs`;
	var TAB_CLASS = `${SCRIPT_ID}-tab`;
	function releaseFocusOnPress(event) {
		event.preventDefault();
		const focused = document.activeElement;
		if (focused && focused !== document.body) focused.blur();
	}
	function createYoutubePanels({ labels, onTitleChange }) {
		let selection = initialPanelSelection;
		let panels = [];
		let row = null;
		let chatWatch = null;
		let watchedFrame = null;
		let tabButtons = new Map();
		let marked = new Set();
		const titleOf = (panel) => youtubePanelTitle(panel) || (panel.kind === "chat" ? labels().chat : labels().panel);
		function stopChatWatch() {
			chatWatch?.();
			chatWatch = null;
			watchedFrame = null;
		}
		function watchChat(chat) {
			const frame = findChatFrame(chat?.element);
			if (frame === watchedFrame) return;
			stopChatWatch();
			if (!frame) return;
			watchedFrame = frame;
			chatWatch = watchChatTitle(frame, onTitleChange);
		}
		function removeRow() {
			row?.remove();
			row = null;
			tabButtons = new Map();
		}
		function clearMarks() {
			marked.forEach((node) => node.removeAttribute(PANEL_ATTRIBUTE));
			marked = new Set();
		}
		function select(panel) {
			selection = nextPanelSelection(selection, panels.map((entry) => entry.element), panel?.element || null);
			mark();
			refreshRow();
		}
		function mark() {
			for (const node of marked) if (!panels.some((panel) => panel.element === node)) {
				node.removeAttribute(PANEL_ATTRIBUTE);
				marked.delete(node);
			}
			for (const panel of panels) {
				marked.add(panel.element);
				const value = panel.element === selection.selected ? "shown" : "hidden";
				if (panel.element.getAttribute(PANEL_ATTRIBUTE) !== value) panel.element.setAttribute(PANEL_ATTRIBUTE, value);
			}
		}
		function buildRow() {
			const tablist = document.createElement("div");
			tablist.id = YOUTUBE_TABS_ID;
			tablist.setAttribute("role", "tablist");
			tablist.addEventListener("mousedown", releaseFocusOnPress);
			return tablist;
		}
		function buildTab(panel) {
			const button = document.createElement("button");
			button.type = "button";
			button.className = TAB_CLASS;
			button.setAttribute("role", "tab");
			button.addEventListener("click", () => select(panel));
			return button;
		}
		function refreshRow() {
			if (!row) return;
			for (const panel of panels) {
				const button = tabButtons.get(panel.element);
				if (!button) continue;
				const title = titleOf(panel);
				if (button.textContent !== title) button.textContent = title;
				if (button.title !== title) button.title = title;
				const selected = panel.element === selection.selected;
				button.setAttribute("aria-selected", String(selected));
			}
		}
		function syncRow(inner) {
			if (panels.length < 2) {
				removeRow();
				return;
			}
			if (!row) row = buildRow();
			for (const [element, button] of tabButtons) if (!panels.some((panel) => panel.element === element)) {
				button.remove();
				tabButtons.delete(element);
			}
			let cursor = row.firstElementChild;
			for (const panel of panels) {
				let button = tabButtons.get(panel.element);
				if (!button) {
					button = buildTab(panel);
					tabButtons.set(panel.element, button);
				}
				if (button !== cursor) row.insertBefore(button, cursor);
				cursor = button.nextElementSibling;
			}
			if (row.parentNode !== inner || inner.firstElementChild !== row) inner.prepend(row);
			refreshRow();
		}
		function detach() {
			stopChatWatch();
			removeRow();
			clearMarks();
			selection = {
				...selection,
				previous: null
			};
		}
		return {
			get row() {
				return row;
			},
			contains(node) {
				return Boolean(row && node && row.contains(node));
			},
			sync(watch, found, { filling, fullscreen, request }) {
				const inner = findSecondaryInner(watch);
				panels = found;
				if (!filling || !inner) {
					detach();
					if (found.length === 0 && !fullscreen) selection = initialPanelSelection;
					return;
				}
				const requested = request ? panelOfRequest(found, request)?.element || null : null;
				selection = nextPanelSelection(selection, found.map((panel) => panel.element), requested);
				watchChat(found.find((panel) => panel.kind === CHAT_PANEL));
				mark();
				syncRow(inner);
			},
			refreshTitles() {
				refreshRow();
			},
			release() {
				detach();
				panels = [];
			},
			forget() {
				selection = initialPanelSelection;
			}
		};
	}
	var PLACED_BY_TUBEKIT = `${TWO_COLUMN_SELECTOR}${NOT_SIDE_RAIL_PANEL_OPEN_SELECTOR}`;
	var TWO_COLUMN_SCOPE = `${SHOWN_SCOPE} ${PLACED_BY_TUBEKIT}`;
	var FILL_SCOPE = `html.${ACTIVE_CLASS}.${FILL_CLASS} ${PLACED_BY_TUBEKIT}`;
	var ROOT_SELECTOR = `#${SCRIPT_ID}-root`;
	var TABS_SELECTOR = `#${YOUTUBE_TABS_ID}`;
	var INNER_IN_FILL = `${FILL_SCOPE} ${SECONDARY_INNER_SELECTOR}`;
	var SHOWN_MARK = `[${PANEL_ATTRIBUTE}='shown']`;
	var HIDDEN_MARK = `[${PANEL_ATTRIBUTE}='hidden']`;
	var inBothScopes = (selector) => `${TWO_COLUMN_SCOPE} ${selector},\n    ${FILL_SCOPE} ${selector}`;
	function addStyles() {
		if (document.getElementById(`tubekit-styles`)) return;
		const style = document.createElement("style");
		style.id = `${SCRIPT_ID}-styles`;
		style.textContent = `
    ${inBothScopes(SECONDARY_SELECTOR)} {
      position: sticky !important;
      top: calc(var(--ytd-masthead-height, 56px) + 12px) !important;
      align-self: flex-start !important;
      height: calc(100dvh - var(--ytd-masthead-height, 56px) - 24px) !important;
      max-height: calc(100dvh - var(--ytd-masthead-height, 56px) - 24px) !important;
      min-height: 280px !important;
      margin-top: 12px !important;
      padding-top: 0 !important;
      overflow-x: clip !important;
      overflow-y: clip !important;
    }

    ${TWO_COLUMN_SCOPE}${SIDE_RAIL_SELECTOR} ${SECONDARY_SELECTOR} {
      top: var(--ytd-masthead-height, 56px) !important;
      height: calc(100dvh - var(--ytd-masthead-height, 56px) - 16px) !important;
      max-height: calc(100dvh - var(--ytd-masthead-height, 56px) - 16px) !important;
      margin-top: 0 !important;
    }

    ${inBothScopes(SECONDARY_INNER_SELECTOR)} {
      display: flex !important;
      flex-direction: column !important;
      height: 100% !important;
      max-height: 100% !important;
      min-height: 0 !important;
      overflow-x: clip !important;
      overflow-y: clip !important;
    }

    ${RELATED_SELECTORS.map((selector) => `${TWO_COLUMN_SCOPE} ${SECONDARY_INNER_SELECTOR} > ${selector}`).join(",\n    ")} {
      display: none !important;
    }

    #${SCRIPT_ID}-root,
    ${TABS_SELECTOR} {
      --${SCRIPT_ID}-bg: var(--yt-sys-color-baseline--base-background, var(--yt-spec-base-background, #fff));
      --${SCRIPT_ID}-text: var(--yt-sys-color-baseline--text-primary, var(--yt-spec-text-primary, #0f0f0f));
      --${SCRIPT_ID}-text-secondary: var(--yt-sys-color-baseline--text-secondary, var(--yt-spec-text-secondary, #606060));
      --${SCRIPT_ID}-outline: var(--yt-sys-color-baseline--outline, var(--yt-spec-10-percent-layer, rgba(0, 0, 0, .1)));
      --${SCRIPT_ID}-hover: var(--yt-sys-color-baseline--additive-background, var(--yt-spec-10-percent-layer, rgba(0, 0, 0, .05)));
      --${SCRIPT_ID}-selected: var(--yt-sys-color-baseline--button-chip-background-hover, var(--yt-spec-badge-chip-background, rgba(0, 0, 0, .1)));
    }

    #${SCRIPT_ID}-root {
      box-sizing: border-box;
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 180px;
      overflow: hidden;
      color: var(--${SCRIPT_ID}-text);
      background: var(--${SCRIPT_ID}-bg);
    }

    html[dark] #${SCRIPT_ID}-root,
    html[dark] ${TABS_SELECTOR} {
      color-scheme: dark;
      --${SCRIPT_ID}-bg: var(--yt-sys-color-baseline--base-background, var(--yt-spec-base-background, #0f0f0f));
      --${SCRIPT_ID}-text: var(--yt-sys-color-baseline--text-primary, var(--yt-spec-text-primary, #f1f1f1));
      --${SCRIPT_ID}-text-secondary: var(--yt-sys-color-baseline--text-secondary, var(--yt-spec-text-secondary, #aaa));
      --${SCRIPT_ID}-outline: var(--yt-sys-color-baseline--outline, var(--yt-spec-10-percent-layer, rgba(255, 255, 255, .2)));
      --${SCRIPT_ID}-hover: var(--yt-sys-color-baseline--additive-background, var(--yt-spec-10-percent-layer, rgba(255, 255, 255, .1)));
      --${SCRIPT_ID}-selected: var(--yt-sys-color-baseline--button-chip-background-hover, var(--yt-spec-badge-chip-background, rgba(255, 255, 255, .2)));
    }

    ${HELD_STYLES}

    #${SCRIPT_ID}-tabs {
      position: relative;
      z-index: 2;
      display: grid;
      grid-template-columns: 1fr 1fr;
      flex: 0 0 auto;
      gap: 4px;
      padding: 0 0 8px;
      margin-right: var(--${SCRIPT_ID}-content-inset, 0px);
      background: var(--${SCRIPT_ID}-bg);
      border-bottom: 1px solid var(--${SCRIPT_ID}-outline);
    }

    .${SCRIPT_ID}-tab {
      box-sizing: border-box;
      min-width: 0;
      height: 38px;
      padding: 0 12px;
      overflow: hidden;
      color: var(--${SCRIPT_ID}-text-secondary);
      font: 500 14px/38px Roboto, Arial, sans-serif;
      text-align: center;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
      background: transparent;
      border: 0;
      border-radius: 8px;
    }

    .${SCRIPT_ID}-tab:hover {
      background: var(--${SCRIPT_ID}-hover);
    }

    .${SCRIPT_ID}-tab[aria-selected='true'] {
      color: var(--${SCRIPT_ID}-text);
      background: var(--${SCRIPT_ID}-selected);
      font-weight: 600;
    }

    ${TABS_SELECTOR} {
      position: relative;
      z-index: 2;
      display: none;
      flex: 0 0 auto;
      gap: 4px;
      padding: 0 0 8px;
      margin: 0;
      background: var(--${SCRIPT_ID}-bg);
      border-bottom: 1px solid var(--${SCRIPT_ID}-outline);
    }

    ${FILL_SCOPE} ${TABS_SELECTOR} {
      display: flex;
    }

    ${TABS_SELECTOR} .${SCRIPT_ID}-tab {
      flex: 1 1 0;
    }

    ${PANEL_CONTAINER_SELECTORS.map((container) => `${INNER_IN_FILL} > ${container}`).join(",\n    ")} {
      display: flex !important;
      flex: 0 0 0 !important;
      flex-direction: column !important;
      min-height: 0 !important;
      height: 0 !important;
      margin: 0 !important;
      overflow: visible !important;
    }

    ${PANEL_CONTAINER_SELECTORS.map((container) => `${INNER_IN_FILL} > ${container}:has(${SHOWN_MARK})`).join(",\n    ")} {
      flex: 1 1 0 !important;
      height: auto !important;
    }

    ${INNER_IN_FILL} ${SHOWN_MARK} {
      flex: 1 1 0 !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      margin: 0 !important;
    }

    ${INNER_IN_FILL} ${HIDDEN_MARK} {
      position: absolute !important;
      width: 100% !important;
      height: 0 !important;
      min-height: 0 !important;
      max-height: 0 !important;
      margin: 0 !important;
      overflow: hidden !important;
      pointer-events: none !important;
      visibility: hidden !important;
    }

    #${SCRIPT_ID}-body {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      overflow: hidden;
    }

    .${SCRIPT_ID}-pane {
      position: absolute;
      inset: 0;
      box-sizing: border-box;
      display: none;
      overflow-x: hidden;
      overflow-y: auto;
      padding-right: var(--${SCRIPT_ID}-pane-gutter, 0px);
      overscroll-behavior: contain;
      scrollbar-gutter: stable;
    }

    #${SCRIPT_ID}-root[data-thin-scrollbar='true'] .${SCRIPT_ID}-pane {
      scrollbar-width: thin;
    }

    .${SCRIPT_ID}-pane[data-active='true'] {
      display: block;
    }

    #${SCRIPT_ID}-comments-pane ytd-comment-thread-renderer,
    #${SCRIPT_ID}-related-pane ytd-compact-video-renderer,
    #${SCRIPT_ID}-related-pane yt-lockup-view-model {
      content-visibility: auto;
      contain-intrinsic-size: auto 150px;
    }

    #${SCRIPT_ID}-comments-pane ytd-comment-thread-renderer:has(ytd-commentbox[is-emoji-picker-displayed]) {
      content-visibility: visible;
    }

    #${SCRIPT_ID}-comments-pane ytd-commentbox #emojis {
      box-sizing: border-box !important;
      width: auto !important;
      max-width: 100% !important;
      right: 0 !important;
    }

    #${SCRIPT_ID}-comments-pane ytd-commentbox yt-emoji-picker-renderer,
    #${SCRIPT_ID}-comments-pane ytd-commentbox yt-emoji-picker-renderer #categories-wrapper,
    #${SCRIPT_ID}-comments-pane ytd-commentbox yt-emoji-picker-renderer #category-buttons,
    #${SCRIPT_ID}-comments-pane ytd-commentbox yt-emoji-picker-renderer #search-panel {
      box-sizing: border-box !important;
      width: 100% !important;
      max-width: 100% !important;
    }

    #${SCRIPT_ID}-comments-pane > ${COMMENTS_SELECTOR} {
      box-sizing: border-box !important;
      width: 100% !important;
      max-width: none !important;
      margin: 0 !important;
      padding: 8px 0 24px !important;
    }

    ${RELATED_SELECTORS.map((selector) => `#${SCRIPT_ID}-related-pane > ${selector}`).join(",\n    ")} {
      box-sizing: border-box !important;
      display: block !important;
      width: 100% !important;
      max-width: none !important;
      margin: 0 !important;
      padding: 8px 0 24px !important;
    }

    ${NOT_TWO_COLUMN_SELECTORS.map((selector) => `${selector} ${ROOT_SELECTOR}`).join(",\n    ")} {
      display: none !important;
    }
  `;
		(document.head || document.documentElement).appendChild(style);
	}
	var SCROLLBAR_AREA_WIDTH = 14;
	var SCROLL_IDLE_MS = 150;
	var state = {
		generation: 0,
		videoId: null,
		watch: null,
		root: null,
		commentsPane: null,
		relatedPane: null,
		commentsRegion: null,
		relatedRegion: null,
		videoPreviewRegion: null,
		commentsFollower: null,
		activeTab: "comments",
		scrollTop: {
			comments: 0,
			related: 0
		},
		lifecycle: initialLifecycle,
		youtubePanelOpen: false,
		youtubePanelList: [],
		panelRequest: null,
		panelSelectionVideoId: null,
		evaluationTimer: 0,
		lastPaneScrollAt: 0,
		specialObserver: null,
		appObserver: null,
		observerTarget: null
	};
	var labels = () => {
		return (document.documentElement.lang || navigator.language || "").toLowerCase().startsWith("ko") ? {
			comments: "댓글",
			related: "관련 동영상",
			chat: "채팅",
			panel: "패널"
		} : {
			comments: "Comments",
			related: "Related videos",
			chat: "Chat",
			panel: "Panel"
		};
	};
	var youtubePanels = createYoutubePanels({
		labels,
		onTitleChange: () => youtubePanels.refreshTitles()
	});
	var isOwnNode = (node) => node.id === YOUTUBE_TABS_ID;
	var isOwnInsertion = (record) => record.type === "childList" && [...record.addedNodes, ...record.removedNodes].every(isOwnNode);
	function isRootBroken(watch) {
		return !state.root.isConnected || state.root.parentNode !== findSecondaryInner(watch) || !state.root.contains(state.commentsPane) || !state.root.contains(state.relatedPane);
	}
	function isWrongGeneration(watch) {
		const pageVideo = pageVideoId(watch);
		return state.watch !== watch || pageVideo !== null && pageVideo !== state.videoId;
	}
	function observe(measurePanel) {
		const watch = findWatch();
		const mounted = Boolean(state.root);
		const twoColumn = isTwoColumnScreen(watch);
		const leaving = mounted && isTwoColumnScreenLeft(watch);
		const videoAddress = isVideoPage();
		const gone = mounted && !videoAddress && isWatchHidden(watch);
		const fullscreen = isFullscreen(watch);
		const wrongGeneration = mounted && isWrongGeneration(watch);
		const brokenRoot = mounted && isRootBroken(watch);
		const phase = state.lifecycle.phase;
		const mayReveal = twoColumn && (phase === "released" || wrongGeneration || brokenRoot || phase === "held" && !fullscreen && !state.youtubePanelOpen);
		const measured = Boolean(measurePanel || mayReveal);
		if (measured) {
			state.youtubePanelList = findYoutubePanels(watch);
			state.youtubePanelOpen = state.youtubePanelList.length > 0;
		}
		return {
			watch,
			measured,
			observation: {
				videoId: videoAddress ? urlVideoId() : null,
				twoColumn,
				leaving,
				gone,
				pageFollowsUrl: pageFollowsUrl(watch),
				fullscreen,
				youtubePanel: state.youtubePanelOpen,
				wrongGeneration,
				brokenRoot,
				currentTab: mounted && state.videoId ? {
					videoId: state.videoId,
					tab: state.activeTab
				} : null
			}
		};
	}
	function buildRoot() {
		const text = labels();
		const root = document.createElement("section");
		root.id = `${SCRIPT_ID}-root`;
		root.setAttribute("aria-label", `${text.comments} / ${text.related}`);
		const tabs = document.createElement("div");
		tabs.id = `${SCRIPT_ID}-tabs`;
		tabs.setAttribute("role", "tablist");
		for (const tabName of ["comments", "related"]) {
			const button = document.createElement("button");
			button.type = "button";
			button.className = `${SCRIPT_ID}-tab`;
			button.dataset.tab = tabName;
			button.id = `${SCRIPT_ID}-${tabName}-tab`;
			button.setAttribute("role", "tab");
			button.setAttribute("aria-controls", `${SCRIPT_ID}-${tabName}-pane`);
			button.textContent = text[tabName];
			button.addEventListener("click", () => {
				switchTab(tabName);
				syncVideoPreview();
			});
			tabs.appendChild(button);
		}
		tabs.addEventListener("mousedown", releaseFocusOnPress);
		const body = document.createElement("div");
		body.id = `${SCRIPT_ID}-body`;
		const commentsPane = document.createElement("div");
		commentsPane.id = `${SCRIPT_ID}-comments-pane`;
		commentsPane.className = `${SCRIPT_ID}-pane`;
		commentsPane.dataset.tab = "comments";
		commentsPane.setAttribute("role", "tabpanel");
		commentsPane.setAttribute("aria-labelledby", `${SCRIPT_ID}-comments-tab`);
		commentsPane.addEventListener("scroll", recordPaneScroll, { passive: true });
		const relatedPane = document.createElement("div");
		relatedPane.id = `${SCRIPT_ID}-related-pane`;
		relatedPane.className = `${SCRIPT_ID}-pane`;
		relatedPane.dataset.tab = "related";
		relatedPane.setAttribute("role", "tabpanel");
		relatedPane.setAttribute("aria-labelledby", `${SCRIPT_ID}-related-tab`);
		relatedPane.addEventListener("scroll", recordPaneScroll, { passive: true });
		body.append(commentsPane, relatedPane);
		root.append(tabs, body);
		state.root = root;
		state.commentsPane = commentsPane;
		state.relatedPane = relatedPane;
		return root;
	}
	function refreshLabels() {
		if (!state.root) return;
		const text = labels();
		const commentsTab = state.root.querySelector(`[data-tab='comments'].${SCRIPT_ID}-tab`);
		const relatedTab = state.root.querySelector(`[data-tab='related'].${SCRIPT_ID}-tab`);
		if (commentsTab && commentsTab.textContent !== text.comments) commentsTab.textContent = text.comments;
		if (relatedTab && relatedTab.textContent !== text.related) relatedTab.textContent = text.related;
		const label = `${text.comments} / ${text.related}`;
		if (state.root.getAttribute("aria-label") !== label) state.root.setAttribute("aria-label", label);
	}
	function isHidden() {
		return state.lifecycle.phase === HELD;
	}
	function isPaneShown(pane) {
		return Boolean(pane) && !isHidden() && pane.getClientRects().length > 0;
	}
	function saveActiveScrollTop() {
		const pane = state.activeTab === "comments" ? state.commentsPane : state.relatedPane;
		if (isPaneShown(pane)) state.scrollTop[state.activeTab] = pane.scrollTop;
	}
	function recordPaneScroll(event) {
		const pane = event.currentTarget;
		const tab = pane.dataset.tab;
		if (!isPaneShown(pane) || pane.scrollTop === state.scrollTop[tab]) return;
		state.lastPaneScrollAt = performance.now();
		state.scrollTop[tab] = pane.scrollTop;
	}
	function syncScrollbarInsets() {
		const pane = state.activeTab === "comments" ? state.commentsPane : state.relatedPane;
		if (!state.root || !pane || pane.offsetWidth === 0) return;
		let scrollbar = measureScrollbar(pane);
		if (setRootThinScrollbar(scrollbar > 0)) scrollbar = measureScrollbar(pane);
		setRootVariable("pane-gutter", `${Math.max(0, SCROLLBAR_AREA_WIDTH - scrollbar)}px`);
		setRootVariable("content-inset", `${Math.max(scrollbar, SCROLLBAR_AREA_WIDTH)}px`);
	}
	function measureScrollbar(pane) {
		return Math.max(0, pane.offsetWidth - pane.clientWidth);
	}
	function setRootThinScrollbar(thin) {
		const value = String(thin);
		if (state.root.dataset.thinScrollbar === value) return false;
		state.root.dataset.thinScrollbar = value;
		return true;
	}
	function setRootVariable(name, value) {
		const property = `--${SCRIPT_ID}-${name}`;
		if (state.root.style.getPropertyValue(property) === value) return;
		state.root.style.setProperty(property, value);
	}
	function switchTab(tabName, options = {}) {
		if (!state.root || !["comments", "related"].includes(tabName)) return;
		if (!options.keepSaved) saveActiveScrollTop();
		state.activeTab = tabName;
		state.root.querySelectorAll(`.${SCRIPT_ID}-tab`).forEach((button) => {
			const selected = button.dataset.tab === tabName;
			button.setAttribute("aria-selected", String(selected));
		});
		state.root.querySelectorAll(`.${SCRIPT_ID}-pane`).forEach((pane) => {
			pane.dataset.active = String(pane.dataset.tab === tabName);
		});
		const activePane = tabName === "comments" ? state.commentsPane : state.relatedPane;
		const generation = state.generation;
		const target = options.reset ? 0 : state.scrollTop[tabName];
		requestAnimationFrame(() => {
			if (generation !== state.generation || !activePane?.isConnected || state.activeTab !== tabName) return;
			activePane.scrollTop = target;
			activePane.dispatchEvent(new Event("scroll"));
			syncScrollbarInsets();
		});
	}
	function observeSpecialPanels() {
		state.specialObserver?.disconnect();
		const inner = findSecondaryInner(state.watch);
		if (!inner) return;
		const generation = state.generation;
		let pending = false;
		state.specialObserver = new MutationObserver((records) => {
			if (pending || state.root && records.every((record) => !record.target.isConnected || state.root.contains(record.target) || youtubePanels.contains(record.target) || isOwnInsertion(record))) return;
			pending = true;
			requestAnimationFrame(() => {
				pending = false;
				if (generation === state.generation) advanceLifecycle();
			});
		});
		state.specialObserver.observe(inner, {
			attributes: true,
			attributeFilter: YOUTUBE_PANEL_ATTRIBUTES,
			childList: true,
			subtree: true
		});
	}
	function shouldHostVideoPreview() {
		return Boolean(state.root && state.lifecycle.phase === "shown" && state.activeTab === "related");
	}
	function syncVideoPreview() {
		if (!state.videoPreviewRegion) return;
		if (shouldHostVideoPreview()) state.videoPreviewRegion.take();
		else state.videoPreviewRegion.restore();
	}
	function syncReplacedRelated() {
		if (!state.root?.isConnected || !state.relatedPane) return;
		const region = state.relatedRegion;
		if (!region.replaced(state.watch)) return;
		const savedScrollTop = state.activeTab === "related" && isPaneShown(state.relatedPane) ? state.relatedPane.scrollTop : state.scrollTop.related;
		if (!region.take(state.watch)) return;
		state.scrollTop.related = savedScrollTop;
		const generation = state.generation;
		requestAnimationFrame(() => {
			if (generation === state.generation && state.activeTab === "related" && state.relatedPane) state.relatedPane.scrollTop = savedScrollTop;
		});
	}
	function applyHeld(held) {
		document.documentElement.classList.toggle(HELD_CLASS, held);
		state.root.dataset.suspended = String(held);
	}
	function mount(watch, initialTab) {
		if (!findSecondaryInner(watch) || !findNativeRelated(watch)) return false;
		state.generation += 1;
		state.watch = watch;
		state.videoId = urlVideoId();
		if (state.panelSelectionVideoId !== null && state.panelSelectionVideoId !== state.videoId) forgetPanelSelection();
		else if (state.panelSelectionVideoId === null) youtubePanels.forget();
		state.panelSelectionVideoId = state.videoId;
		state.activeTab = initialTab;
		state.scrollTop = {
			comments: 0,
			related: 0
		};
		const root = buildRoot();
		state.relatedRegion = createRelatedRegion(state.relatedPane, root);
		state.commentsRegion = createCommentsRegion(state.commentsPane, root);
		state.videoPreviewRegion = createVideoPreviewRegion(state.relatedPane);
		state.commentsFollower = createCommentsFollower({
			region: state.commentsRegion,
			watch
		});
		state.relatedRegion.take(watch, (related) => related.before(root));
		document.documentElement.classList.add(ACTIVE_CLASS);
		applyHeld(false);
		switchTab(initialTab, { reset: true });
		observeSpecialPanels();
		state.commentsFollower.start();
		return true;
	}
	function teardown() {
		state.specialObserver?.disconnect();
		state.specialObserver = null;
		state.commentsFollower?.dispose();
		youtubePanels.release();
		const comments = state.commentsRegion;
		const related = state.relatedRegion;
		const relatedBeforeComments = related?.node && related.node.nextElementSibling === comments?.node ? comments.node : null;
		comments?.restore(state.watch, { videoId: pageVideoId(state.watch) });
		related?.restore(state.watch, {
			videoId: pageVideoId(state.watch),
			before: relatedBeforeComments
		});
		state.videoPreviewRegion?.restore();
		state.root?.remove();
		document.documentElement.classList.remove(ACTIVE_CLASS, HELD_CLASS, FILL_CLASS);
		state.generation += 1;
		state.root = null;
		state.commentsPane = null;
		state.relatedPane = null;
		state.commentsRegion = null;
		state.relatedRegion = null;
		state.videoPreviewRegion = null;
		state.commentsFollower = null;
		state.videoId = null;
		state.watch = null;
	}
	var reflectors = {
		teardown,
		mount: (effect, watch) => mount(watch, effect.tab),
		saveScroll: () => saveActiveScrollTop(),
		hide: () => applyHeld(true),
		unhide: () => applyHeld(false),
		restoreTab: () => switchTab(state.activeTab, { keepSaved: true })
	};
	function syncYoutubePanels(watch, phase, observation, measured) {
		if (!state.root || !measured) return;
		const filling = phase === "held" && state.youtubePanelList.length > 0 && !observation.fullscreen;
		document.documentElement.classList.toggle(FILL_CLASS, filling);
		youtubePanels.sync(watch, state.youtubePanelList, {
			filling,
			fullscreen: observation.fullscreen,
			request: state.panelRequest
		});
		state.panelRequest = null;
	}
	function forgetPanelSelection() {
		youtubePanels.forget();
		state.panelRequest = null;
	}
	function forgetStalePanelSelection(videoId) {
		if (state.root || state.panelSelectionVideoId === null || state.panelSelectionVideoId === videoId) return;
		forgetPanelSelection();
		state.panelSelectionVideoId = null;
	}
	function advanceLifecycle(facts = {}, { measurePanel = true } = {}) {
		const { watch, observation, measured } = observe(measurePanel);
		const { state: next, effects } = step(state.lifecycle, {
			...observation,
			...facts
		});
		for (const effect of effects) if (reflectors[effect.type](effect, watch) === false) {
			state.lifecycle = mountFailed(next);
			forgetStalePanelSelection(observation.videoId);
			return;
		}
		state.lifecycle = next;
		forgetStalePanelSelection(observation.videoId);
		syncYoutubePanels(watch, next.phase, {
			...observation,
			...facts
		}, measured);
		syncVideoPreview();
	}
	function evaluate() {
		addStyles();
		refreshLabels();
		advanceLifecycle();
		if (state.root) {
			state.commentsFollower.refresh();
			syncReplacedRelated();
			syncVideoPreview();
			syncScrollbarInsets();
		}
	}
	function isInsideAdoptedContent(node) {
		return Boolean(state.commentsRegion?.contains(node) || state.relatedRegion?.contains(node) || state.videoPreviewRegion?.contains(node));
	}
	var isIrrelevantTarget = (node) => !node.isConnected || isInsideAdoptedContent(node) || youtubePanels.contains(node) || isPlayerArea(node);
	var isIdleOffWatch = () => !state.root && !isVideoPage();
	var isOtherHiddenChange = (record) => record.type === "attributes" && record.attributeName === "hidden" && record.target !== state.watch;
	var onlyIrrelevantChanges = (records) => records.every((record) => isIrrelevantTarget(record.target) || isOtherHiddenChange(record) || isOwnInsertion(record) || Boolean(state.videoPreviewRegion?.isOwnMove(record)));
	function onAppMutations(records) {
		if (isIdleOffWatch() || onlyIrrelevantChanges(records)) return;
		advanceLifecycle({}, { measurePanel: false });
		scheduleEvaluation();
	}
	function scheduleEvaluation(delay = 80) {
		clearTimeout(state.evaluationTimer);
		const run = () => {
			const wait = SCROLL_IDLE_MS - (performance.now() - state.lastPaneScrollAt);
			if (state.lastPaneScrollAt > 0 && wait > 0) {
				state.evaluationTimer = window.setTimeout(run, wait);
				return;
			}
			evaluate();
		};
		state.evaluationTimer = window.setTimeout(run, delay);
	}
	function retargetObserver() {
		const target = findApp() || document.documentElement;
		if (!target || target === state.observerTarget) return;
		state.appObserver?.disconnect();
		state.observerTarget = target;
		state.appObserver = new MutationObserver(onAppMutations);
		state.appObserver.observe(target, {
			attributes: true,
			attributeFilter: [...SCREEN_ATTRIBUTES, WATCH_HIDDEN_ATTRIBUTE],
			childList: true,
			subtree: true
		});
	}
	function onFullscreenChange() {
		if (isBrowserFullscreen()) advanceLifecycle({ fullscreen: true });
		scheduleEvaluation(0);
	}
	function onUrlChanged() {
		advanceLifecycle();
		scheduleEvaluation(0);
	}
	function boot() {
		if (!isDesktopSite()) return () => {};
		addStyles();
		state.appObserver = new MutationObserver((records) => {
			retargetObserver();
			onAppMutations(records);
		});
		state.observerTarget = document.documentElement;
		state.appObserver.observe(document.documentElement, {
			childList: true,
			subtree: true
		});
		retargetObserver();
		const controller = new AbortController();
		const { signal } = controller;
		const capture = {
			capture: true,
			signal
		};
		document.addEventListener("yt-navigate-start", () => scheduleEvaluation(150), capture);
		document.addEventListener("yt-navigate-finish", () => scheduleEvaluation(0), capture);
		document.addEventListener("yt-page-data-updated", () => scheduleEvaluation(0), capture);
		window.addEventListener("fullscreenchange", onFullscreenChange, capture);
		window.addEventListener("popstate", onUrlChanged, capture);
		window.addEventListener("urlchange", onUrlChanged, capture);
		window.addEventListener("resize", () => scheduleEvaluation(180), {
			passive: true,
			signal
		});
		watchPanelRequests((request) => {
			state.panelRequest = request;
			scheduleEvaluation(0);
		}, signal);
		document.addEventListener("DOMContentLoaded", () => {
			retargetObserver();
			scheduleEvaluation(0);
		}, {
			once: true,
			signal
		});
		scheduleEvaluation(0);
		return () => {
			controller.abort();
			clearTimeout(state.evaluationTimer);
			state.appObserver?.disconnect();
			state.commentsFollower?.dispose();
			state.specialObserver?.disconnect();
			youtubePanels.release();
		};
	}
	var right_rail_comments_default = {
		id: "right-rail-comments",
		start: boot
	};
	function redirectTo(url) {
		location.replace(url);
	}
	function redirectIfShorts() {
		const id = shortsVideoId();
		if (!id) return;
		const rest = new URLSearchParams(location.search).toString();
		redirectTo(`/watch?v=${id}${rest ? `&${rest}` : ""}${location.hash}`);
	}
	function watchEndpointFor(endpoint) {
		const id = endpoint && endpoint.reelWatchEndpoint && endpoint.reelWatchEndpoint.videoId;
		if (!isVideoId(id)) return null;
		return {
			id,
			endpoint: {
				clickTrackingParams: endpoint.clickTrackingParams,
				commandMetadata: { webCommandMetadata: {
					url: `/watch?v=${id}`,
					webPageType: "WEB_PAGE_TYPE_WATCH",
					rootVe: 3832
				} },
				watchEndpoint: { videoId: id }
			}
		};
	}
	function rewriteEndpoint(event) {
		const detail = event.detail;
		const watch = detail && watchEndpointFor(detail.endpoint);
		if (!watch) return;
		detail.endpoint = watch.endpoint;
		if ("href" in detail) detail.href = `/watch?v=${watch.id}`;
	}
	function start$1() {
		const controller = new AbortController();
		const { signal } = controller;
		redirectIfShorts();
		document.addEventListener("yt-navigate", rewriteEndpoint, {
			capture: true,
			signal
		});
		document.addEventListener("yt-navigate-finish", redirectIfShorts, { signal });
		window.addEventListener("popstate", redirectIfShorts, { signal });
		window.addEventListener("navigate", rewriteEndpoint, {
			capture: true,
			signal
		});
		window.addEventListener("state-navigateend", redirectIfShorts, { signal });
		return () => controller.abort();
	}
	var shorts_to_watch_default = {
		id: "shorts-to-watch",
		start: start$1
	};
	var PREFIX = "tubekit-video-rotation";
	var STYLE_ID = `${PREFIX}-styles`;
	var player = (angle) => `${PLAYER_SELECTOR}.${PREFIX}-${angle}${NOT_AD_SELECTOR}`;
	var video = (angle) => `${player(angle)}:not(.ended-mode) video.html5-main-video`;
	var storyboard = (angle) => `${player(angle)} .ytp-tooltip-bg[style*="/sb/"]`;
	var css = `
  ${video(90)}, ${video(270)} {
    left: var(--${PREFIX}-left) !important;
    top: var(--${PREFIX}-top) !important;
    width: var(--${PREFIX}-width) !important;
    height: var(--${PREFIX}-height) !important;
    transform: none !important;
  }
  ${video(90)} { rotate: 90deg !important; }
  ${video(180)} { rotate: 180deg !important; }
  ${video(270)} { rotate: 270deg !important; }
  ${storyboard(90)} { transform: rotate(90deg) scale(var(--${PREFIX}-preview-scale, 1)) !important; }
  ${storyboard(180)} { transform: rotate(180deg) !important; }
  ${storyboard(270)} { transform: rotate(270deg) scale(var(--${PREFIX}-preview-scale, 1)) !important; }
  ${storyboard(90)}, ${storyboard(270)} {
    box-shadow: 0 0 0 calc(1px / var(--${PREFIX}-preview-scale, 1)) #fff !important;
  }
  ${player(90)} .ytp-tooltip:has(> .ytp-tooltip-bg[style*="/sb/"]),
  ${player(270)} .ytp-tooltip:has(> .ytp-tooltip-bg[style*="/sb/"]) {
    background-color: transparent !important;
  }
  ${AD_PLAYER_SELECTORS.map((selector) => `${selector} .${PREFIX}-button`).join(",\n  ")} {
    display: none !important;
  }
  .${PREFIX}-button svg {
    transform: translateX(2px);
  }
`;
	function addRotationStyles() {
		if (document.getElementById(STYLE_ID)) return;
		const parent = document.head || document.documentElement;
		if (!parent) return;
		const style = document.createElement("style");
		style.id = STYLE_ID;
		style.textContent = css;
		parent.appendChild(style);
	}
	var SVG_NS = "http://www.w3.org/2000/svg";
	var LABEL = "영상 회전";
	var BUTTON_CLASS = `${PREFIX}-button`;
	var ANGLES = [
		90,
		180,
		270
	];
	var STRETCH = "yt:stretch=";
	var BOX_PROPERTIES = [
		"left",
		"top",
		"width",
		"height"
	];
	var TOOLTIP_GAP = 11;
	var rotation = {
		angle: 0,
		videoId: null,
		originalRatio: NaN,
		originalKeywords: [],
		stretched: false,
		cleanupPending: false,
		ad: false,
		player: null,
		playerObserver: null,
		video: null,
		videoObserver: null,
		controls: null,
		controlsObserver: null,
		boxFrame: 0,
		relayoutFrame: 0,
		relayoutPending: false,
		tooltip: null
	};
	function isQuarterTurn() {
		return rotation.angle % 180 === 90;
	}
	function playerShowsCurrentVideo(player) {
		return playerFollowsVideo(player, rotation.videoId);
	}
	function keywordsWithStretch(value) {
		const original = rotation.originalKeywords;
		const rest = original.filter((keyword) => !keyword.startsWith(STRETCH));
		const own = original.find((keyword) => keyword.startsWith(STRETCH));
		return [...rest, value === null ? own || STRETCH : `${STRETCH}${value}`].join(",");
	}
	function nearlyEqual(a, b) {
		return Math.abs(a - b) <= Math.max(a, b) * 1e-6;
	}
	function createIcon() {
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("fill", "none");
		svg.setAttribute("height", "24");
		svg.setAttribute("viewBox", "0 0 24 24");
		svg.setAttribute("width", "24");
		const stroke = {
			stroke: "white",
			"stroke-width": "2",
			"stroke-linecap": "round",
			"stroke-linejoin": "round"
		};
		for (const [tag, attributes] of [
			["rect", {
				x: "3.2",
				y: "7",
				width: "10.5",
				height: "13",
				rx: "1.5"
			}],
			["path", { d: "M13.2 2.5A7.5 7.5 0 0 1 20.7 10" }],
			["path", { d: "M18.4 7.9L20.7 10.2L23 7.9" }]
		]) {
			const shape = document.createElementNS(SVG_NS, tag);
			for (const [name, value] of Object.entries({
				...attributes,
				...stroke
			})) shape.setAttribute(name, value);
			svg.appendChild(shape);
		}
		return svg;
	}
	function createButton() {
		const button = document.createElement("button");
		button.className = `ytp-button ${BUTTON_CLASS}`;
		button.setAttribute("aria-label", LABEL);
		button.setAttribute("data-tooltip-title", LABEL);
		button.setAttribute("data-title-no-tooltip", LABEL);
		button.appendChild(createIcon());
		button.addEventListener("click", rotateClockwise);
		button.addEventListener("click", hideTooltip);
		button.addEventListener("mouseenter", showTooltip);
		button.addEventListener("focus", showTooltip);
		button.addEventListener("mouseleave", hideTooltip);
		button.addEventListener("blur", hideTooltip);
		return button;
	}
	function createTooltip() {
		const tooltip = document.createElement("div");
		tooltip.className = `ytp-tooltip ytp-bottom ${PREFIX}-tooltip`;
		tooltip.setAttribute("aria-hidden", "true");
		const wrapper = document.createElement("div");
		wrapper.className = "ytp-tooltip-text-wrapper";
		wrapper.setAttribute("aria-hidden", "true");
		const bottom = document.createElement("div");
		bottom.className = "ytp-tooltip-bottom-text";
		const text = document.createElement("span");
		text.className = "ytp-tooltip-text";
		text.textContent = LABEL;
		bottom.appendChild(text);
		wrapper.appendChild(bottom);
		tooltip.appendChild(wrapper);
		return tooltip;
	}
	function showTooltip(event) {
		const button = event.currentTarget;
		const player = playerContaining(button);
		if (!player || button.disabled) return;
		if (!rotation.tooltip) rotation.tooltip = createTooltip();
		const tooltip = rotation.tooltip;
		if (tooltip.parentElement !== player) player.appendChild(tooltip);
		const playerRect = player.getBoundingClientRect();
		const buttonRect = button.getBoundingClientRect();
		const chrome = player.querySelector(".ytp-chrome-bottom");
		const anchorTop = chrome ? chrome.getBoundingClientRect().top : buttonRect.top;
		const width = tooltip.offsetWidth;
		const centered = buttonRect.left - playerRect.left + buttonRect.width / 2 - width / 2;
		tooltip.style.left = `${Math.min(Math.max(centered, 12), playerRect.width - width - 12)}px`;
		tooltip.style.top = `${Math.round(anchorTop - playerRect.top - TOOLTIP_GAP - tooltip.offsetHeight)}px`;
		tooltip.removeAttribute("aria-hidden");
	}
	function hideTooltip() {
		rotation.tooltip?.setAttribute("aria-hidden", "true");
	}
	function ensureButton(player) {
		const settings = player.querySelector(".ytp-right-controls-left .ytp-settings-button") || player.querySelector(".ytp-right-controls .ytp-settings-button");
		if (!settings) {
			observeControls(player.querySelector(".ytp-chrome-bottom") || player);
			return;
		}
		const buttons = [...document.querySelectorAll(`.${BUTTON_CLASS}`)];
		const button = buttons.find((node) => player.contains(node)) || createButton();
		for (const extra of buttons) if (extra !== button) extra.remove();
		if (button.nextElementSibling !== settings) settings.before(button);
		button.disabled = rotation.ad;
		observeControls(settings.closest(".ytp-right-controls") || settings.parentElement);
	}
	function observeControls(controls) {
		if (rotation.controls === controls) return;
		rotation.controlsObserver?.disconnect();
		rotation.controls = controls;
		rotation.controlsObserver = new MutationObserver(() => {
			const player = findPlayer();
			if (player && isVideoPage()) ensureButton(player);
		});
		rotation.controlsObserver.observe(controls, {
			childList: true,
			subtree: true
		});
	}
	function observePlayer(player) {
		if (rotation.player === player) return;
		rotation.playerObserver?.disconnect();
		rotation.player = player;
		rotation.playerObserver = new MutationObserver(() => {
			if (isAdShowing(player) !== rotation.ad) syncRotation();
			else endViewingWhenPlayerClosed();
		});
		rotation.playerObserver.observe(player, {
			attributes: true,
			attributeFilter: ["class"]
		});
	}
	function observeVideo(player) {
		const video = player.querySelector("video.html5-main-video") || player.querySelector("video");
		if (video === rotation.video) return;
		rotation.videoObserver?.disconnect();
		rotation.video = video;
		rotation.videoObserver = null;
		if (!video) return;
		rotation.videoObserver = new MutationObserver(scheduleBoxUpdate);
		rotation.videoObserver.observe(video, {
			attributes: true,
			attributeFilter: ["style"]
		});
	}
	function updateBox(player) {
		if (!isQuarterTurn()) return;
		const rect = videoContentRect(player);
		if (!rect) return;
		const box = {
			left: Math.round(rect.left) + (rect.width - rect.height) / 2,
			top: Math.round(rect.top) + (rect.height - rect.width) / 2,
			width: rect.height,
			height: rect.width
		};
		for (const name of BOX_PROPERTIES) {
			const property = `--${PREFIX}-${name}`;
			const value = `${box[name]}px`;
			if (player.style.getPropertyValue(property) !== value) player.style.setProperty(property, value);
		}
	}
	function scheduleBoxUpdate() {
		if (rotation.boxFrame || !rotation.angle) return;
		rotation.boxFrame = requestAnimationFrame(() => {
			rotation.boxFrame = 0;
			const player = findPlayer();
			if (player) updateBox(player);
		});
	}
	function syncWatchRatio(player) {
		const watch = findWatch(player);
		const ratio = videoAspectRatio(player);
		if (!watch || !Number.isFinite(ratio) || !("videoHeightToWidthRatio_" in watch)) return;
		const heightToWidth = 1 / ratio;
		if (!nearlyEqual(Number(watch.videoHeightToWidthRatio_), heightToWidth)) watch.videoHeightToWidthRatio_ = heightToWidth;
	}
	function scheduleRelayout(followPlayer = true) {
		if (followPlayer) rotation.relayoutPending = true;
		cancelAnimationFrame(rotation.relayoutFrame);
		rotation.relayoutFrame = requestAnimationFrame(() => {
			rotation.relayoutFrame = 0;
			const player = findPlayer();
			if (!player) return;
			if (rotation.relayoutPending && !isAdShowing(player)) {
				syncWatchRatio(player);
				rotation.relayoutPending = false;
			}
			requestLayout();
			updateBox(player);
		});
	}
	function reportAspect(player) {
		if (isQuarterTurn()) {
			const target = 1 / rotation.originalRatio;
			if (rotation.stretched && nearlyEqual(videoAspectRatio(player), target)) return;
			if (!setVideoKeywords(player, keywordsWithStretch(`1:${rotation.originalRatio}`))) return;
			rotation.stretched = true;
			scheduleRelayout();
			return;
		}
		if (!rotation.stretched) return;
		if (!setVideoKeywords(player, keywordsWithStretch(null))) return;
		rotation.stretched = false;
		scheduleRelayout();
	}
	function applyRotation(player) {
		const active = rotation.angle !== 0 && !rotation.ad;
		if (!rotation.ad && playerShowsCurrentVideo(player)) reportAspect(player);
		if (active) updateBox(player);
		if (active && isQuarterTurn()) player.style.setProperty(`--${PREFIX}-preview-scale`, String(1 / rotation.originalRatio));
		for (const angle of ANGLES) player.classList.toggle(`${PREFIX}-${angle}`, active && rotation.angle === angle);
	}
	function resetForVideo(videoId) {
		const wasStretched = rotation.stretched;
		rotation.videoId = videoId;
		rotation.angle = 0;
		rotation.originalRatio = NaN;
		rotation.originalKeywords = [];
		rotation.stretched = false;
		if (wasStretched) rotation.cleanupPending = true;
	}
	function clearLeftoverStretch(player) {
		if (!rotation.cleanupPending) return;
		if (rotation.ad || !playerShowsCurrentVideo(player)) {
			scheduleRelayout(false);
			return;
		}
		rotation.originalKeywords = videoKeywords(player);
		if (setVideoKeywords(player, keywordsWithStretch(null))) {
			rotation.cleanupPending = false;
			scheduleRelayout();
		}
		rotation.originalKeywords = [];
	}
	function syncRotation() {
		if (!isDesktopSite()) return;
		const player = findPlayer();
		if (!player || !isVideoPage() && rotation.player !== player) return;
		addRotationStyles();
		observePlayer(player);
		observeVideo(player);
		const ad = isAdShowing(player);
		const adStarted = ad && !rotation.ad;
		const adEnded = !ad && rotation.ad;
		rotation.ad = ad;
		if (isVideoPage()) ensureButton(player);
		const button = player.querySelector(`.${BUTTON_CLASS}`);
		if (button) button.disabled = rotation.ad;
		if (rotation.ad) hideTooltip();
		const videoId = currentVideoId(player);
		if (videoId && videoId !== rotation.videoId) resetForVideo(videoId);
		if (adStarted && rotation.stretched) scheduleRelayout(false);
		if (adEnded && (rotation.relayoutPending || rotation.angle !== 0)) scheduleRelayout();
		clearLeftoverStretch(player);
		applyRotation(player);
	}
	function isPlayerShown(player) {
		const rect = player.getBoundingClientRect();
		return rect.width > 0 && rect.height > 0;
	}
	function endViewingWhenPlayerClosed() {
		const player = rotation.player;
		if (isVideoPage() || !player || isPlayerShown(player) || !isStopped(player)) return;
		if (rotation.angle === 0 && !rotation.stretched) return;
		resetForVideo(null);
		applyRotation(player);
	}
	function rotateClockwise() {
		const player = findPlayer();
		if (!player) return;
		syncRotation();
		if (rotation.ad || !rotation.videoId || rotation.cleanupPending || !playerShowsCurrentVideo(player)) return;
		if (!rotation.stretched && !Number.isFinite(rotation.originalRatio)) {
			rotation.originalRatio = videoAspectRatio(player);
			rotation.originalKeywords = videoKeywords(player);
		}
		if (!Number.isFinite(rotation.originalRatio)) return;
		rotation.angle = (rotation.angle + 90) % 360;
		applyRotation(player);
	}
	function onMediaEvent(event) {
		if (playerOfMediaEvent(event)) syncRotation();
	}
	function start() {
		if (!isDesktopSite() || isEmbedShortsOrChatPage()) return () => {};
		const controller = new AbortController();
		const capture = {
			capture: true,
			signal: controller.signal
		};
		for (const type of [
			"loadstart",
			"loadedmetadata",
			"playing"
		]) document.addEventListener(type, onMediaEvent, capture);
		document.addEventListener("yt-navigate-start", endViewingWhenPlayerClosed, capture);
		document.addEventListener("yt-navigate-finish", syncRotation, capture);
		document.addEventListener("yt-player-updated", syncRotation, capture);
		document.addEventListener("yt-page-data-updated", syncRotation, capture);
		window.addEventListener("resize", scheduleBoxUpdate, {
			passive: true,
			signal: controller.signal
		});
		document.addEventListener("fullscreenchange", scheduleBoxUpdate, capture);
		syncRotation();
		return () => {
			controller.abort();
			rotation.controlsObserver?.disconnect();
			rotation.playerObserver?.disconnect();
			rotation.videoObserver?.disconnect();
		};
	}
	var features_default = [
		right_rail_comments_default,
		shorts_to_watch_default,
		max_quality_default,
		{
			id: "video-rotation",
			start
		},
		background_play_default,
		mobile_chat_default,
		mobile_comment_extras_default
	];
	function inFrame() {
		try {
			return window.top !== window;
		} catch {
			return true;
		}
	}
	var framed = inFrame();
	for (const feature of features_default) if (isChatPage()) feature.startInChat?.();
	else if (framed && isDesktopBlankPage()) feature.startInBlankPage?.();
	else if (!framed || feature.frames) feature.start();
})();
