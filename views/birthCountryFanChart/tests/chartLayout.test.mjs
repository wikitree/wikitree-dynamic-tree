import test from "node:test";
import assert from "node:assert/strict";
import { adaptiveLabel } from "../chartLayout.js";

test("labels remain readable, fit their ring, and reveal detail when zoomed", () => {
    const base = { label: "ABCDEFGHIJKLMNO", ringWidth: 90, radius: 500, sectorAngle: 10, fontSize: 10 };
    const fit = adaptiveLabel({ ...base, pixelsPerUnit: 0.5 });
    const zoom = adaptiveLabel({ ...base, pixelsPerUnit: 2 });
    assert.ok(fit.visible && zoom.visible);
    assert.equal(fit.fontSize * 0.5, 9);
    assert.ok(zoom.text.length > fit.text.length);
    assert.ok(fit.text.length * fit.fontSize * 0.62 <= base.ringWidth - 12);
});

test("dense outer labels appear on zoom only when angular space permits", () => {
    const base = { label: "Example Ancestor", ringWidth: 80, radius: 670, sectorAngle: 0.7, fontSize: 7 };
    assert.equal(adaptiveLabel({ ...base, pixelsPerUnit: 0.6 }).visible, false);
    assert.equal(adaptiveLabel({ ...base, pixelsPerUnit: 3 }).visible, true);
    assert.equal(adaptiveLabel({ ...base, sectorAngle: 0.1, pixelsPerUnit: 10 }).visible, false);
    assert.equal(adaptiveLabel({ ...base, ringWidth: 13, pixelsPerUnit: 3 }).visible, false);
});
