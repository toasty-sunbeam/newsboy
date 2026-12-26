// Whether photos are shown as pixel art. Remembered in this browser.
import { browser } from '$app/environment';

const KEY = 'newsboy:pixel-pictures';

let on = $state(!browser || localStorage.getItem(KEY) !== 'off');

export const pixelPictures = {
	get on() {
		return on;
	},
	set on(value: boolean) {
		on = value;
		localStorage.setItem(KEY, value ? 'on' : 'off');
	}
};
