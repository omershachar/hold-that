/* The odd things a giant does when it hunts nobody (src/sim/giants.js: g.pose), laid over the figure's pose (giantfig.js poseFigures calls this last, once a figure a frame).
   g.pose is data: { name: 'sniff' | 'stare' | 'sit' | 'rock' | 'turn' | 'laugh' | null, k: 0..1 how far into it, bow: the body bent forward (sniffing: 1; the head goes down to the ground, and the rules put the nape there too), nod: the head down (up below 0),
   rock: a sway (rad), sit: 0..1 how far down }. The head's turn is the rules' own look (g.look, right round in a 'turn'), which the figure already follows.
   It only adds to what poseFigures set this frame (the torso, the body), or blends the head's tip toward the pose: nothing here builds or replaces a mesh */
const mix = (a, b, k) => a + (b - a) * k;
export function poseOdd(F, g) {
  if (F.head && !F.headAt) F.headAt = F.head.position.clone(); // (where the head sits on the body at rest: the pose moves it from there, and puts it back)
  const p = g.pose, k = p && !g.down ? p.k || 0 : 0; if (F.headAt) F.head.position.set(F.headAt.x, F.headAt.y - (10.3 * (p ? p.bow : 0) + 1.5 * (p ? p.sit : 0)) * k, F.headAt.z + 3.5 * (p ? Math.max(0, p.bow) : 0) * k);
  if (F.neck) { if (F.neckAt == null) F.neckAt = F.neck.rotation.x; F.neck.rotation.x = F.neckAt + 1.2 * (p ? Math.max(0, p.bow) : 0) * k; }
  if (!(k > 0)) return;
  if (F.torso) F.torso.rotation.x += 1.1 * p.bow * k; // bent over, nose to the dirt
  if (F.head) F.head.rotation.x = mix(F.head.rotation.x, 0.9 * p.nod + 0.35 * p.bow, k); // the head tipped down to the ground (or back, laughing)
  if (F.body) { F.body.rotation.z += p.rock * k; F.body.position.y -= 2.6 * p.sit * k; } // a sway; sunk down sitting
}
