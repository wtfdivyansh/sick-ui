// Flat artwork exported from the eight canvas prints in Silk Carousel.
function print(id: string, label: string, alt: string) {
  return { id, label, alt, src: `https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/assets/silk-prints/${id}.webp` };
}

export const silkImages = {
  sol: print("sol", "Sol", "A cream and orange sun on red rays"),
  tide: print("tide", "Tide", "Blue scalloped waves beneath a coral sun"),
  bloom: print("bloom", "Bloom", "Bright orange, pink and white flowers"),
  orbit: print("orbit", "Orbit", "Planets circling a gold sun on a black star field"),
  dune: print("dune", "Dune", "A pale sun above layers of rose and purple dunes"),
  check: print("check", "Check", "A lime and black checkerboard swirling around a pink center"),
  fern: print("fern", "Fern", "Pale green fern fronds against a golden sun"),
  iris: print("iris", "Iris", "A turquoise eye surrounded by violet rays"),
};
