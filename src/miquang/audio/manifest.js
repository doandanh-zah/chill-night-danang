// Bundler-owned URLs; no third-party requests or provider at runtime.
export const RECORDINGS={
  river:new URL('./assets/river.mp3',import.meta.url).href,
  wind:new URL('./assets/wind.mp3',import.meta.url).href,
  simmer:new URL('./assets/simmer.mp3',import.meta.url).href,
  fire:new URL('./assets/fire.mp3',import.meta.url).href,
  motorbike:new URL('./assets/motorbike.mp3',import.meta.url).href,
};
