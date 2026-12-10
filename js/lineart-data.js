// Line drawing of the Heritage house, traced over the opening photo (img/opening/day.jpg, 1264 x 688).
// Each stroke is a polyline: [x1, y1, x2, y2, ...] in the photo's pixel coordinates.
// Used by the opening (js/main.js): the logo's outline opens into one long line that settles on `roofline`, the top
// of the building, and the beans break into short dashes that land on `inner`, every other line of the drawing.
// Then the photo comes up underneath.

const rect = (x1, y1, x2, y2) => [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];
const eaveY = x => 441 + (x - 160) * (25 / 272);          // left-wing eave above the veranda
const sillY = x => 516 + (x - 157) * (5 / 283);           // veranda sill

const posts = [160, 196, 219, 262, 302, 340, 378, 410].map(x => [x, eaveY(x) + 7, x, sillY(x)]);
const slatsRight = [462, 474, 486, 498, 509].map(y => [222, y, 440, y + 3]);
const slatsLeft = [458, 470, 482, 494, 506].map(y => [163, y, 216, y + 1]);
const vents = [[500, 508], [524, 535], [552, 563], [582, 594], [613, 627], [662, 672]].map(([a, b]) => rect(a, 573, b, 592));
const railing = [672, 680, 688, 696, 704].map(x => [x, 533, x, 560]);

const SILHOUETTE = [[28, 468, 150, 402, 300, 338, 335, 322, 420, 336, 527, 376], [527, 376, 642, 374], [645, 374, 680, 346, 712, 392], [712, 392, 777, 422], [777, 422, 902, 366, 1105, 342]]
  .map(s => s.join());   // strokes the roofline already covers

export const LINEART = {
  w: 1264,
  h: 688,
  // The top of the building as one open line, in two halves that both start at the pavilion's peak and run outwards.
  // Each half is [gable, wing]: the gable is what the logo's roof becomes, the wing is what its stretched wall and floor become.
  roofline: {
    left:  [[680, 346, 643, 374, 527, 376], [527, 376, 420, 336, 335, 322, 300, 338, 150, 402, 28, 468]],
    right: [[680, 346, 712, 392, 777, 422], [777, 422, 902, 366, 1105, 342, 1190, 452, 1264, 470]],
  },
  // The roof edge above the verandas, running the whole width of the house (left eave, pavilion eave, right eave).
  // It is one of the inner lines.
  ribbon: [28, 468, 160, 441, 432, 466, 445, 449, 655, 424, 825, 456, 850, 469, 1190, 452],
  strokes: [
    // left wing: roof
    [28, 468, 150, 402, 300, 338, 335, 322, 420, 336, 527, 376],
    [335, 322, 182, 428, 160, 441],
    [527, 376, 468, 390, 432, 458],
    [200, 415, 438, 440], [245, 388, 448, 412], [290, 360, 478, 386],
    // left wing: wall, side door, veranda screen
    [60, 472, 60, 562],
    rect(121, 474, 130, 545),
    [157, 516, 440, 521],
    ...posts, ...slatsRight, ...slatsLeft,
    [207, 522, 207, 560],
    // left platform
    [12, 563, 176, 575, 440, 571],
    [10, 580, 176, 594, 483, 588],
    [164, 598, 164, 629, 483, 618],
    // pavilion: roof
    [527, 376, 642, 374],
    [645, 374, 680, 346, 712, 392],
    [642, 375, 655, 422],
    [447, 455, 655, 430],
    [655, 430, 823, 462],
    [712, 392, 777, 422],
    [480, 425, 650, 406], [505, 400, 647, 390],
    // pavilion: pillars
    [637, 430, 637, 560], [660, 428, 660, 560],
    [745, 448, 745, 560], [763, 450, 763, 560],
    // pavilion: plinth, vents, steps
    [483, 560, 648, 563, 772, 562],
    [483, 567, 648, 570, 700, 568],
    [483, 567, 483, 614], [648, 570, 648, 630], [690, 569, 690, 620],
    [483, 597, 648, 600, 690, 597],
    [483, 614, 648, 630, 690, 621],
    ...vents,
    [682, 592, 768, 591], [686, 604, 760, 602], [692, 615, 778, 612],
    // behind the pavilion: door, window, sill, railing
    rect(500, 474, 538, 556),
    rect(582, 480, 606, 526),
    [540, 524, 637, 528],
    [668, 533, 705, 533], ...railing,
    // right wing: roof
    [777, 422, 902, 366, 1105, 342],
    [662, 480, 825, 471],
    [800, 440, 1185, 425], [845, 410, 1140, 395], [880, 385, 1110, 368],
    // right wing: wall, doors, window
    rect(775, 487, 812, 540), [793, 487, 793, 540],
    [898, 473, 898, 562], [1100, 461, 1100, 562],
    rect(962, 468, 1010, 566),
    [1142, 461, 1218, 463, 1218, 535, 1144, 535, 1142, 461], [1180, 462, 1181, 535],
    // right platform and steps
    [772, 566, 840, 570, 1264, 581],
    [840, 577, 1264, 584],
    [772, 585, 840, 590, 1264, 599],
    [778, 612, 840, 614, 1264, 630],
    [922, 590, 1012, 592], [917, 602, 1005, 602], [912, 614, 1002, 615],
    [1012, 592, 1012, 603], [1005, 602, 1004, 615],
  ],
};
// Everything under the roofline: the veranda's roof edge and every stroke the roofline does not already cover.
LINEART.inner = [LINEART.ribbon, ...LINEART.strokes.filter(s => !SILHOUETTE.includes(s.join()))];
