// the curve `round` of polar charts: from point to point the angle and the
// radius change evenly, so points of the same radius are on a circle, a line
// between them would pass nearer to the center (by 3% of the radius of two
// months of a year), a curve of d3 of the points in x and y around the center
// (as lineRadial gives them), as curveLinear with points between; the shorter way around of points
// of more than half a circle
export { curveRound };

// a point every 3 degrees
const step = Math.PI/60, tau = 2*Math.PI;

class Round {
    constructor(context) {
        this._context = context;
    }
    areaStart() {
        this._line = 0;
    }
    areaEnd() {
        this._line = NaN;
    }
    lineStart() {
        this._last = null;
        this._count = 0;
    }
    lineEnd() {
        if (this._line || (this._line !== 0 && this._count == 1))
            this._context.closePath();
        this._line = 1 - this._line;
    }
    point(px, py) {
        const [x, y] = [+px, +py];
        const r = Math.hypot(x, y), a = Math.atan2(x, -y);
        if (!this._last)
            this._line ? this._context.lineTo(x, y) : this._context.moveTo(x, y);
        else {
            const [a0, r0] = this._last;
            // (the center has the angle of the other point)
            const turn = r0 < 1e-9 || r < 1e-9 ? 0 : ((a - a0 + 3*Math.PI) % tau + tau) % tau - Math.PI;
            const start = r0 < 1e-9 ? a : a0;
            const n = Math.ceil(Math.abs(turn)/step - 1e-6);
            for (let i = 1; i < n; i++) {
                const [ai, ri] = [start + turn*i/n, r0 + (r - r0)*i/n];
                this._context.lineTo(ri*Math.sin(ai), -ri*Math.cos(ai));
            }
            this._context.lineTo(x, y);
        }
        this._last = [a, r];
        this._count++;
    }
}
const curveRound = context => new Round(context);
