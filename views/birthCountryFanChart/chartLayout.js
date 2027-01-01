/** Decide whether a label can be shown in its annular wedge. All dimensions are chart units. */
export function adaptiveLabel({
    label = "",
    ringWidth = 0,
    radius = 0,
    sectorAngle = 0,
    fontSize = 0,
    pixelsPerUnit = 1,
} = {}) {
    const text = String(label);
    const scale = Number.isFinite(pixelsPerUnit) ? pixelsPerUnit : 1;
    const angularHeight = (Math.max(0, radius) * Math.max(0, sectorAngle) * Math.PI) / 180;
    const size = scale > 0 ? Math.max(fontSize, 9 / scale) : fontSize;
    const visible = scale > 0 && fontSize > 0 && angularHeight >= size * 1.05;
    const capacity = Math.floor(Math.max(0, ringWidth - 12) / Math.max(1, size * 0.62));
    if (!visible || capacity < 2 || !text) return { text: "", visible: false, fontSize: size };
    return { text: text.length <= capacity ? text : `${text.slice(0, capacity - 1)}…`, visible: true, fontSize: size };
}
