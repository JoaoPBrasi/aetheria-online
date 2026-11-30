import type Phaser from 'phaser';
import {
  WarriorRigMotion,
  type Joint,
  type RigInput,
} from './warrior-rig-pose';

type Pose = ReturnType<WarriorRigMotion['sample']>;
type Point = { x: number; y: number };
type Piece = Phaser.GameObjects.Image;

export const WARRIOR_RIG_TEXTURE = 'warrior-rig-parts';

const project = (joint: Joint): Point => ({
  x: Math.round(joint.x),
  y: Math.round(joint.y - joint.height),
});

function direction(yaw: number) {
  const x = Math.cos(yaw);
  const y = Math.sin(yaw);
  return Math.abs(x) > Math.abs(y) ? 'side' : y > 0 ? 'front' : 'back';
}

function mount(piece: Piece, at: Point, rotation = 0) {
  piece.setPosition(at.x, at.y).setRotation(rotation);
}

// Peças verticais são orientadas pelo osso. A sobreposição cobre as juntas.
function fitBone(piece: Piece, start: Point, end: Point, width: number) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  mount(piece, start, Math.atan2(-dx, dy));
  piece.setDisplaySize(width, Math.hypot(dx, dy) + 5);
}

export class WarriorRig {
  readonly view: Phaser.GameObjects.Container;
  private readonly motion = new WarriorRigMotion();
  private readonly head: Piece;
  private readonly torso: Piece;
  private readonly legs: [Piece, Piece][];
  private readonly arms: [Piece, Piece, Piece, Piece][];
  private readonly joints: Phaser.GameObjects.Graphics;
  private pose?: Pose;
  private hurt = false;

  constructor(scene: Phaser.Scene) {
    this.view = scene.add.container().setVisible(false);
    const piece = (frame: string, x = 0.5, y = 0.5) => {
      const image = scene.add
        .image(0, 0, WARRIOR_RIG_TEXTURE, frame)
        .setOrigin(x, y);
      this.view.add(image);
      return image;
    };
    this.legs = [
      [piece('leg', 0.5, 0.13), piece('boot', 0.45, 0.82)],
      [piece('leg', 0.5, 0.13), piece('boot', 0.45, 0.82)],
    ];
    this.torso = piece('torso-front', 0.5, 0.1);
    this.head = piece('male-front');
    this.arms = [
      [
        piece('upper-arm', 0.5, 0.14),
        piece('forearm', 0.5, 0.12),
        piece('pauldron'),
        piece('sword', 0.5, 0.87),
      ],
      [
        piece('upper-arm', 0.5, 0.14),
        piece('forearm', 0.5, 0.12),
        piece('pauldron'),
        piece('shield'),
      ],
    ];
    this.joints = scene.add.graphics();
    this.view.add(this.joints);
  }

  reset() {
    this.motion.reset();
    this.pose = undefined;
    this.joints.clear();
  }

  render(
    input: RigInput,
    female: boolean,
    { debug, hurt, freeze }: { debug: boolean; hurt: boolean; freeze: boolean },
  ) {
    const nextPose = this.motion.sample(input);
    if (!this.pose || !freeze) this.pose = nextPose;
    if (!this.view.visible) return;
    const pose = this.pose;
    const legLayers: { y: number; pieces: Piece[] }[] = [];
    const armLayers: { y: number; pieces: Piece[] }[] = [];

    pose.legs.forEach((leg, i) => {
      const [thigh, boot] = this.legs[i]!;
      const hip = project(leg.root);
      const knee = project(leg.bend);
      const foot = project(leg.end);
      fitBone(thigh, hip, knee, 9);
      const shin = Math.atan2(foot.x - knee.x, foot.y - knee.y);
      mount(boot, foot, -Math.max(-0.5, Math.min(0.5, shin)));
      boot.setDisplaySize(
        11,
        Math.max(8, Math.hypot(foot.x - knee.x, foot.y - knee.y) + 3),
      );
      boot.setFlipX(Math.cos(pose.lowerYaw) < 0);
      legLayers.push({ y: leg.end.y, pieces: [thigh, boot] });
    });

    pose.arms.forEach((arm, i) => {
      const [upper, forearm, pauldron, gear] = this.arms[i]!;
      const shoulder = project(arm.root);
      const elbow = project(arm.bend);
      const hand = project(arm.end);
      fitBone(upper, shoulder, elbow, 7);
      fitBone(forearm, elbow, hand, 8);
      mount(pauldron, shoulder, upper.rotation * 0.45);
      pauldron.setFlipX(arm.side > 0);
      if (arm.side < 0) {
        const tip = project(pose.swordTip);
        const dx = tip.x - hand.x;
        const dy = tip.y - hand.y;
        mount(gear, hand, Math.atan2(dx, -dy));
        gear.setDisplaySize(
          12,
          Math.max(10, Math.hypot(dx, dy) / gear.originY),
        );
      } else {
        mount(gear, project(pose.shield));
        gear.setDisplaySize(11 + 12 * Math.abs(Math.sin(pose.aim)), 22);
      }
      armLayers.push({
        y:
          (arm.root.y +
            arm.end.y +
            (arm.side > 0 ? pose.shield.y - arm.end.y : 0)) /
          2,
        pieces: [upper, forearm, pauldron, gear],
      });
    });

    const chest = project(pose.chest);
    const pelvis = project(pose.pelvis);
    const torsoView = direction(pose.upperYaw);
    this.torso.setFrame('torso-' + torsoView);
    this.torso.setFlipX(torsoView === 'side' && Math.cos(pose.upperYaw) < 0);
    this.torso.setDisplaySize(
      torsoView === 'side' ? 17 : 21,
      Math.max(16, Math.hypot(chest.x - pelvis.x, chest.y - pelvis.y) + 6),
    );
    mount(
      this.torso,
      chest,
      Math.atan2(chest.x - pelvis.x, pelvis.y - chest.y),
    );

    const headView = direction(pose.aim);
    this.head.setFrame((female ? 'female-' : 'male-') + headView);
    const left = headView === 'side' && Math.cos(pose.aim) < 0;
    const hairOffset = female && headView !== 'back' ? 0.08 : 0;
    this.head
      .setOrigin(left ? 0.5 - hairOffset : 0.5 + hairOffset, 0.57)
      .setFlipX(left);
    mount(this.head, project(pose.head));

    const limbs = armLayers.sort((a, b) => a.y - b.y);
    const draws = [
      ...legLayers.sort((a, b) => a.y - b.y).flatMap((layer) => layer.pieces),
      ...limbs
        .filter((layer) => layer.y < pose.chest.y)
        .flatMap((layer) => layer.pieces),
      this.torso,
      this.head,
      ...limbs
        .filter((layer) => layer.y >= pose.chest.y)
        .flatMap((layer) => layer.pieces),
    ];
    draws.forEach((piece, i) => {
      if (this.view.list[i] !== piece) this.view.moveTo(piece, i);
      if (this.hurt !== hurt) piece.setTint(hurt ? 0xffa291 : 0xffffff);
    });
    this.hurt = hurt;
    this.joints.clear();
    if (debug) this.drawJoints(pose);
  }

  private drawJoints(pose: Pose) {
    const bone = (a: Joint, b: Joint) => {
      const start = project(a);
      const end = project(b);
      this.joints
        .lineStyle(1, 0xffdd82)
        .lineBetween(start.x, start.y, end.x, end.y);
      this.joints.fillStyle(0xffee9e).fillCircle(end.x, end.y, 2);
    };
    bone({ x: 0, y: 0, height: 0 }, pose.pelvis);
    bone(pose.pelvis, pose.chest);
    bone(pose.chest, pose.head);
    for (const [parent, limbs] of [
      [pose.pelvis, pose.legs],
      [pose.chest, pose.arms],
    ] as const) {
      for (const limb of limbs) {
        bone(parent, limb.root);
        bone(limb.root, limb.bend);
        bone(limb.bend, limb.end);
      }
    }
    bone(pose.sword, pose.swordTip);
    bone(pose.arms[1]!.end, pose.shield);
  }
}
