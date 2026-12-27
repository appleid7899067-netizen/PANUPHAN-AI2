// Shared neutral palette used by the OpenHands-Neutral and -Neo themes.
// Pure greyscale that bottoms out at true black, so the default dark look reads
// as ink on black rather than a blue-tinted slate.

// HSL channel strings for the neutral grey palette (H=0, S=0%, L=hex/255*100)
// prettier-ignore
const NEUTRAL_HSL = {
  50:  "0 0% 98%",    // #FAFAFA
  100: "0 0% 95.69%", // #F4F4F4
  200: "0 0% 89.41%", // #E4E4E4
  300: "0 0% 76.47%", // #C3C3C3
  400: "0 0% 63.14%", // #A1A1A1
  500: "0 0% 49.02%", // #7D7D7D
  600: "0 0% 36.86%", // #5E5E5E
  700: "0 0% 27.45%", // #464646
  800: "0 0% 18.04%", // #2E2E2E
  850: "0 0% 13.33%", // #222222
  900: "0 0% 9.41%",  // #181818
  950: "0 0% 0%",     // #000000
  975: "0 0% 3.53%",  // #090909
};

export const NEUTRAL_SCALE = {
  "--cool-grey-50": "#FAFAFA",
  "--cool-grey-100": "#F4F4F4",
  "--cool-grey-200": "#E4E4E4",
  "--cool-grey-300": "#C3C3C3",
  "--cool-grey-400": "#A1A1A1",
  "--cool-grey-500": "#7D7D7D",
  "--cool-grey-600": "#5E5E5E",
  "--cool-grey-700": "#464646",
  "--cool-grey-800": "#2E2E2E",
  "--cool-grey-900": "#222222",
  "--cool-grey-925": "#181818",
  "--cool-grey-950": "#000000",
  "--cool-grey-975": "#090909",
};

export const NEUTRAL_HEROUI = {
  "--heroui-background": NEUTRAL_HSL[950],
  "--heroui-background-foreground": NEUTRAL_HSL[50],
  "--heroui-foreground-50": NEUTRAL_HSL[975],
  "--heroui-foreground-100": NEUTRAL_HSL[950],
  "--heroui-foreground-200": NEUTRAL_HSL[900],
  "--heroui-foreground-300": NEUTRAL_HSL[850],
  "--heroui-foreground-400": NEUTRAL_HSL[800],
  "--heroui-foreground-500": NEUTRAL_HSL[700],
  "--heroui-foreground-600": NEUTRAL_HSL[600],
  "--heroui-foreground-700": NEUTRAL_HSL[500],
  "--heroui-foreground-800": NEUTRAL_HSL[400],
  "--heroui-foreground-900": NEUTRAL_HSL[300],
  "--heroui-foreground": NEUTRAL_HSL[300],
  "--heroui-content1": NEUTRAL_HSL[900],
  "--heroui-content1-foreground": NEUTRAL_HSL[100],
  "--heroui-content2": NEUTRAL_HSL[850],
  "--heroui-content2-foreground": NEUTRAL_HSL[200],
  "--heroui-content3": NEUTRAL_HSL[800],
  "--heroui-content3-foreground": NEUTRAL_HSL[300],
  "--heroui-content4": NEUTRAL_HSL[700],
  "--heroui-content4-foreground": NEUTRAL_HSL[400],
  "--heroui-default-50": NEUTRAL_HSL[975],
  "--heroui-default-100": NEUTRAL_HSL[950],
  "--heroui-default-200": NEUTRAL_HSL[900],
  "--heroui-default-300": NEUTRAL_HSL[850],
  "--heroui-default-400": NEUTRAL_HSL[800],
  "--heroui-default-500": NEUTRAL_HSL[700],
  "--heroui-default-600": NEUTRAL_HSL[600],
  "--heroui-default-700": NEUTRAL_HSL[500],
  "--heroui-default-800": NEUTRAL_HSL[400],
  "--heroui-default-900": NEUTRAL_HSL[300],
  "--heroui-default-foreground": NEUTRAL_HSL[50],
  "--heroui-default": NEUTRAL_HSL[800],
};
