import { BlurMask, Canvas, Circle, Group, RadialGradient, Shadow, vec } from '@shopify/react-native-skia';

import { Looks, Orb } from '@/constants/theme';
import { useLook } from '@/features/look/look-store';

/** Room around the collar for its shadow (Alpine) or glow (Navy). */
export const ORB_SEAT_PAD = 64;
/** How far the white rubber collar reaches past the disc. */
export const COLLAR = 16;
/** The navy puck's rolled edge, just past the disc. */
const PUCK = 3;

/**
 * What the orb is set into: a deep-navy soft-touch puck, seated in a thick white rubber
 * collar, well insulated. On Alpine the collar is lit from the top left and casts a soft
 * shadow; on Navy the same white rubber glows faintly onto the dark page. Drawn once,
 * behind the dial, never touchable.
 */
export function OrbSeat({ size }: { size: number }) {
  const look = Looks[useLook()];
  const { collar } = look;
  const c = ORB_SEAT_PAD + size / 2;
  const collarR = size / 2 + COLLAR;
  const puckR = size / 2 + PUCK;
  const box = size + ORB_SEAT_PAD * 2;

  return (
    <Canvas
      pointerEvents="none"
      style={{ position: 'absolute', left: -ORB_SEAT_PAD, top: -ORB_SEAT_PAD, width: box, height: box }}>
      {/* Navy: the white rubber's glow, widest and faintest first. */}
      {collar.glow ? (
        <Group>
          <Circle cx={c} cy={c} r={collarR + 9} color={collar.glow[2]}>
            <BlurMask blur={30} style="normal" />
          </Circle>
          <Circle cx={c} cy={c} r={collarR + 4} color={collar.glow[1]}>
            <BlurMask blur={16} style="normal" />
          </Circle>
          <Circle cx={c} cy={c} r={collarR + 1} color={collar.glow[0]}>
            <BlurMask blur={6} style="normal" />
          </Circle>
        </Group>
      ) : null}

      {/* Alpine: light catching the top left, a soft shadow falling down and right. */}
      {collar.light ? (
        <Circle cx={c - 8} cy={c - 10} r={collarR} color={collar.light}>
          <BlurMask blur={9} style="normal" />
        </Circle>
      ) : null}
      {collar.shadow ? (
        <Circle cx={c + 10} cy={c + 16} r={collarR} color={collar.shadow}>
          <BlurMask blur={15} style="normal" />
        </Circle>
      ) : null}
      {collar.contact ? (
        <Circle cx={c + 3} cy={c + 5} r={collarR} color={collar.contact}>
          <BlurMask blur={4} style="normal" />
        </Circle>
      ) : null}

      {/* The collar: thick white rubber, rounded over its top edge. */}
      <Circle cx={c} cy={c} r={collarR}>
        <RadialGradient c={vec(c, c - collarR * 0.3)} r={collarR * 1.6} colors={[...collar.stops]} positions={[0, 0.7, 1]} />
        <Shadow dx={0} dy={2} blur={1} color={Orb.collarRim} inner />
        <Shadow dx={0} dy={-3} blur={2.5} color={Orb.collarFoot} inner />
      </Circle>
      {collar.outline ? (
        <Circle cx={c} cy={c} r={collarR + 0.5} style="stroke" strokeWidth={1} color={collar.outline} />
      ) : null}

      {/* The puck, sunk into the collar: its edge rolled under, its face matte. */}
      <Circle cx={c} cy={c + 2} r={puckR + 1} color={Orb.puckEdge}>
        <BlurMask blur={1.5} style="normal" />
      </Circle>
      <Circle cx={c} cy={c} r={puckR + 1.5} color={Orb.puckEdge} />
      <Circle cx={c} cy={c} r={puckR}>
        <RadialGradient c={vec(c, c - puckR * 0.24)} r={puckR * 1.5} colors={[...Orb.puck]} positions={[0, 0.55, 1]} />
        <Shadow dx={0} dy={3} blur={2} color={Orb.puckRim} inner />
        <Shadow dx={0} dy={-6} blur={5} color={Orb.puckDeep} inner />
        <Shadow dx={0} dy={0} blur={11} color={Orb.puckWell} inner />
      </Circle>
    </Canvas>
  );
}
