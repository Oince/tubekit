import { SCRIPT_ID } from './constants.js';
import {
  findApp,
  findCommentsHome,
  findNativeComments,
  findNativeRelated,
  findSecondaryInner,
  findVideoPreview,
  pageVideoId,
  supportsVideoPreviewAnchoring,
} from '../../core/youtube.js';

export function createBorrowedRegion({ pane, root, find, markerName, fallbackHome, yieldsToYouTubeMoves = false }) {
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
    },
  };
}

export function createCommentsRegion(pane, root) {
  return createBorrowedRegion({
    pane,
    root,
    find: (watch) => findNativeComments(watch, `#${SCRIPT_ID}-root`),
    markerName: 'comments-home',
    fallbackHome: (watch, home) => (
      home?.isConnected && watch.contains(home) ? home : findCommentsHome(watch)
    ),
  });
}

export function createRelatedRegion(pane, root) {
  return createBorrowedRegion({
    pane,
    root,
    find: findNativeRelated,
    markerName: 'related-home',
    fallbackHome: findSecondaryInner,
    yieldsToYouTubeMoves: true,
  });
}

export function createVideoPreviewRegion(pane) {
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
      if (record.type !== 'childList' || (!ownMoveNode && !ownMoveMarker)) return false;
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
      const fallback = homeParent?.isConnected ? homeParent : findApp();
      fallback?.appendChild(held);
    },
  };
}
