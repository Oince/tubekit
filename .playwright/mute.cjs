exports.default = async ({ page }) => {
  await page.addInitScript(() => {
    const muted = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted');
    Object.defineProperty(HTMLMediaElement.prototype, 'muted', {
      configurable: true,
      enumerable: muted.enumerable,
      get() {
        return muted.get.call(this);
      },
      set() {
        muted.set.call(this, true);
      },
    });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      muted.set.call(this, true);
      return play.apply(this, args);
    };
    for (const type of ['loadstart', 'play', 'playing']) {
      document.addEventListener(type, (event) => {
        if (event.target instanceof HTMLMediaElement) muted.set.call(event.target, true);
      }, true);
    }
  });
};
