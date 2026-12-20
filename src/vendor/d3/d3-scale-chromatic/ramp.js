import {interpolateRgbBasis} from "../d3-interpolate/index.js";

export default scheme => interpolateRgbBasis(scheme[scheme.length - 1]);
