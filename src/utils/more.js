// the scales and curves few definitions name, loaded for the ones which do
// (see loadMore of utils/d3.js and requirements of utils/load.js), their
// names are known before, see scaleNames and curveNames of utils/d3.js
import {
    scaleDiverging, scaleDivergingLog, scaleDivergingPow, scaleDivergingSqrt, scaleDivergingSymlog, scaleIdentity, scaleLog, scalePow,
    scaleQuantile, scaleQuantize, scaleRadial, scaleSequential, scaleSequentialLog, scaleSequentialPow, scaleSequentialQuantile,
    scaleSequentialSqrt, scaleSequentialSymlog, scaleSqrt, scaleSymlog, scaleThreshold,
} from '@/vendor/d3/d3-scale/index.js';
import {
    curveBasis, curveBasisClosed, curveCatmullRom, curveCatmullRomClosed, curveNatural, curveStep, curveStepAfter, curveStepBefore,
} from '@/vendor/d3/d3-shape/index.js';

import { curveRound } from '@/utils/round';

export const scales = {
    diverging: scaleDiverging, divergingLog: scaleDivergingLog, divergingPow: scaleDivergingPow, divergingSqrt: scaleDivergingSqrt,
    divergingSymlog: scaleDivergingSymlog, identity: scaleIdentity, log: scaleLog, pow: scalePow, quantile: scaleQuantile, quantize: scaleQuantize,
    radial: scaleRadial, sequential: scaleSequential, sequentialLog: scaleSequentialLog, sequentialPow: scaleSequentialPow, sequentialQuantile: scaleSequentialQuantile,
    sequentialSqrt: scaleSequentialSqrt, sequentialSymlog: scaleSequentialSymlog, sqrt: scaleSqrt, symlog: scaleSymlog, threshold: scaleThreshold,
};
export const curves = {
    natural: curveNatural, catmullRom: curveCatmullRom, basis: curveBasis, catmullRomClosed: curveCatmullRomClosed, basisClosed: curveBasisClosed,
    step: curveStep, stepBefore: curveStepBefore, stepAfter: curveStepAfter,
    round: curveRound,
};
