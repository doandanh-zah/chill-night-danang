// Bundler-owned URLs; no third-party requests or provider at runtime.
export const RECORDINGS={
  river:new URL('./assets/river.mp3',import.meta.url).href,
  wind:new URL('./assets/wind.mp3',import.meta.url).href,
  simmer:new URL('./assets/simmer.mp3',import.meta.url).href,
  fire:new URL('./assets/fire.mp3',import.meta.url).href,
  motorbike:new URL('./assets/motorbike.mp3',import.meta.url).href,
};

// User selected option A on2026-11-10: "A ok đấy". Custom publisher permission,
// not CC0. Backup/rejected recordings are intentionally absent from this export.
export const APPROVED_VENDOR_SPEECH=Object.freeze({
  id:'maenavarro0929.Tt-banh-bao-A',approved:true,
  url:new URL('./audition/vendor-maenavarro-new-10s.mp3',import.meta.url).href,
  duration:10,sha256:'dd911fd3131451cd732f272de9529322a131d13850898e12b60ad657ed36ac5c',
  sourceURL:'https://tiengdong.com/tieng-rao-banh-bao',
  license:'publisher-free-project-use-statement',
  permissionURL:'https://tiengdong.com/copyright',
  attribution:'maenavarro0929.Tt via TiếngĐộng.com',
  userApproval:'A ok đấy',
});
