// All tunable content: cars, drivers, jobs, challenges, race tracks.
// Map positions are in blocks: [1,2] is an intersection, [1.5,2] is halfway along a street. +x east, +z south (beach).

// top: metres/second. acc: m/s². grip: cornering. tough: 0-1 share of damage ignored.
const CARS = [
  { id:'pip', name:'Pip 1.2', kind:'Hatchback', shape:'hatch', color:'#ff6b4a', top:38, acc:12, grip:1.0, tough:.1, price:0, blurb:'Small, cheerful, yours.' },
  { id:'marlin', name:'Marlin', kind:'Sedan', shape:'sedan', color:'#2aa7a0', top:44, acc:14, grip:1.02, tough:.2, price:1200, blurb:'A proper step up from the Pip.' },
  { id:'mesa', name:'Mesa 4x4', kind:'Off-roader', shape:'suv', color:'#e0a72e', top:43, acc:15, grip:.95, tough:.55, price:2600, need:{job:'freight'}, blurb:'Shrugs off crashes.' },
  { id:'corsair', name:'Corsair V8', kind:'Muscle', shape:'muscle', color:'#c4263a', top:52, acc:19, grip:.86, tough:.3, price:4800, need:{job:'rubber'}, blurb:'Slides everywhere. Happily.' },
  { id:'kestrel', name:'Kestrel', kind:'Sports', shape:'sport', color:'#f4f1e8', top:60, acc:22, grip:1.15, tough:.15, price:9000, need:{job:'harbor'}, blurb:'Sharp, light, quick to forgive.' },
  { id:'goliath', name:'Goliath', kind:'Truck', shape:'truck', color:'#5b6b3a', top:43, acc:15, grip:.92, tough:.85, mass:3.2, price:10000, need:{ch:'rammer'}, blurb:'Three tonnes. Police cars bounce off.' },
  { id:'vanta', name:'Vanta R', kind:'Supercar', shape:'super', color:'#16a34a', top:70, acc:28, grip:1.22, tough:.2, price:20000, need:{job:'grandprix'}, blurb:'Over 250 km/h without nitro.' },
  { id:'helion', name:'Helion', kind:'Hypercar', shape:'super', color:'#1c1f26', top:80, acc:34, grip:1.32, tough:.3, price:38000, need:{job:'king'}, blurb:'The fastest thing on the island.' },
];
const COP = { id:'cop', name:'Patrol', shape:'sedan', color:'#f3f5f7', top:50, acc:18, grip:1.1, tough:.4, mass:1.4 };
const TRAFFIC = ['pip','marlin','mesa','marlin','pip','corsair','taxi','van'];
const EXTRA = {
  taxi:{ id:'taxi', name:'Island Cab', shape:'sedan', color:'#ffc928', top:43, acc:13, grip:1, tough:.3 },
  van:{ id:'van', name:'Bakery Van', shape:'van', color:'#f6efe0', top:36, acc:10, grip:.9, tough:.5, mass:1.8 },
  cop:COP,
};
const spec = id => CARS.find(c => c.id === id) || EXTRA[id] || CARS[0];

// Passive numbers are read by game.js: timer, drift, grip, dmg, fade, foot, quiet, cash.
const DRIVERS = [
  { id:'rio', name:'Rio', role:'Courier', price:0, look:{skin:'#c98d62',hair:'#2b1b14',top:'#ff6b4a',legs:'#2c4a66',hat:'cap'},
    passive:'10% more time on every timed job', p:{timer:1.1}, stats:[3,2,2,3],
    power:'Second wind', does:'Refills nitro and patches 20% damage', cd:30 },
  { id:'juno', name:'Juno', role:'Drifter', price:1500, need:{job:'boardwalk'}, look:{skin:'#8a5a3c',hair:'#e8e2d0',top:'#13a5a0',legs:'#1f2328',hat:'bun'},
    passive:'Drift points x1.5 and 10% more grip', p:{drift:1.5,grip:1.1}, stats:[5,2,2,3],
    power:'Overdrive', does:'Free, endless nitro for 5 seconds', cd:35 },
  { id:'moose', name:'Moose', role:'Mechanic', price:3000, need:{job:'freight'}, look:{skin:'#e3b08c',hair:'#8d3f1d',top:'#3f6fb5',legs:'#3f6fb5',hat:'beard'},
    passive:'Takes half the crash damage', p:{dmg:.5}, stats:[3,5,1,2],
    power:'Field repair', does:'Fixes the car completely, on the move', cd:45 },
  { id:'dash', name:'Dash', role:'Parkour runner', price:4500, need:{ch:'thief'}, look:{skin:'#6f452c',hair:'#17110d',top:'#e9e24a',legs:'#30343c',hat:'band'},
    passive:'Runs 70% faster and takes cars unnoticed', p:{foot:1.7,quiet:1}, stats:[3,2,4,5],
    power:'Ghost', does:'Pass straight through vehicles for 6 seconds', cd:35 },
  { id:'wren', name:'Wren', role:'Hacker', price:8000, need:{job:'shake'}, look:{skin:'#f0c9a8',hair:'#d43d6f',top:'#23262e',legs:'#4a4f5c',hat:'hood'},
    passive:'Police lose interest twice as fast', p:{fade:2}, stats:[3,2,5,3],
    power:'Scramble', does:'Drops two stars and stalls every patrol car', cd:50 },
  { id:'volt', name:'Madame Volt', role:'Kingpin', price:16000, need:{job:'bank'}, look:{skin:'#a86f49',hair:'#101014',top:'#c4263a',legs:'#c4263a',hat:'brim'},
    passive:'Earns 50% more from everything', p:{cash:1.5}, stats:[4,3,3,2],
    power:'Shockwave', does:'Blasts nearby vehicles off the road', cd:30 },
];
const STAT_NAMES = ['Driving','Toughness','Stealth','On foot'];

// after: number of finished jobs needed before it appears.
const JOBS = [
  { id:'fare', name:'First fare', at:[0,2.5], after:0, cash:500, time:75, brief:'A tourist is late for the ferry. Pick them up, drop them at the docks.',
    steps:[{go:[1.5,2],say:'Pick up the tourist'},{go:[3,-1.5],say:'Drop them at the docks'}] },
  { id:'boardwalk', name:'Boardwalk sprint', at:[-3,4], after:0, cash:700, time:55, brief:'Run the beachfront end to end before the clock dies.',
    steps:[{go:[-2,4]},{go:[-1,4]},{go:[0,4]},{go:[1,4]},{go:[2,4]},{go:[3,4]},{go:[3,3]},{go:[2,3]}] },
  { id:'freight', name:'Fragile freight', at:[2,1.5], after:1, cash:900, time:95, maxDmg:40, brief:'Glassware for the hotel. Arrive with under 40% damage taken.',
    steps:[{go:[3,-2.5],say:'Collect the crates'},{go:[-2.5,0],say:'Deliver to the hotel, gently'}] },
  { id:'rubber', name:'Rubber tax', at:[-2,-2.5], after:2, cash:1100, time:80, brief:'Score 3,000 drift points in 80 seconds. Handbrake is your friend.', steps:[{drift:3000,say:'Drift for points'}] },
  { id:'harbor', name:'Harbor loop', at:[2,-1], after:3, cash:1800, race:'harbor', skill:.8, brief:'Three rivals, one lap round the docks. Only first place pays.' },
  { id:'shake', name:'Shake the heat', at:[-1,1.5], after:4, cash:1500, brief:'Someone called in your plates. Lose a two-star chase.', steps:[{heat:2.4},{lose:1,say:'Lose the police'}] },
  { id:'camera', name:'Say cheese', at:[-4,.5], after:4, cash:1200, time:60, brief:'Hit 150 km/h anywhere on the island within a minute.', steps:[{speed:150,say:'Reach 150 km/h'}] },
  { id:'air', name:'Big air', at:[-2.5,4], after:5, cash:1500, time:80, brief:'The beach ramps are open. Stay airborne for 1.2 seconds in one jump.', steps:[{air:1.2,say:'Hit a beach ramp at speed'}] },
  { id:'night', name:'Night shift', at:[0,-.5], after:6, cash:2600, time:170, brief:'Three fares, one clock.',
    steps:[{go:[2,.5],say:'Pick up fare 1'},{go:[-1.5,2],say:'Drop fare 1'},{go:[-3,1.5],say:'Pick up fare 2'},{go:[-1,-3.5],say:'Drop fare 2'},{go:[1.5,-2],say:'Pick up fare 3'},{go:[3.5,3],say:'Drop fare 3'}] },
  { id:'bank', name:'The bank job', at:[1,.5], after:7, cash:5000, brief:'Collect the crew, lose three stars, reach the safehouse.',
    steps:[{go:[0,.5],say:'Pick up the crew at the bank'},{heat:3.4},{lose:1,say:'Lose the police'},{go:[-3.5,-4],say:'Get to the safehouse'}] },
  { id:'grandprix', name:'Downtown grand prix', at:[-1,-1], after:8, cash:6000, race:'downtown', skill:.93, brief:'Two laps between the towers against three quick rivals.' },
  { id:'cargo', name:'Island express', at:[3.5,-3], after:9, cash:5500, time:150, maxDmg:90, brief:'Five drops, every corner of the map.',
    steps:[{go:[4,3.5]},{go:[.5,3]},{go:[-4,2.5]},{go:[-3.5,-4]},{go:[1,-3.5]}].map((s,i)=>({...s,say:`Make drop ${i+1} of 5`})) },
  { id:'exit', name:'Four-star exit', at:[0,-2], after:10, cash:9000, brief:'The whole force is out. Lose them, then make the boat.',
    steps:[{heat:4.4},{lose:1,say:'Lose four stars'},{go:[4,-3.5],say:'Reach the boat'}] },
  { id:'king', name:'King of the coast', at:[4,4], after:11, cash:15000, race:'coast', skill:.86, brief:'The full coast road against the best on the island. Winner takes the crown.' },
];
const TRACKS = {
  harbor:{ name:'Harbor loop', pts:[[3,-1],[4,-1],[4,-2],[4,-3],[4,-4],[3,-4],[2,-4],[2,-3],[2,-2],[2,-1]] },
  downtown:{ name:'Downtown grand prix', laps:2, pts:[[0,-1],[1,-1],[1,0],[2,0],[2,1],[1,1],[0,1],[0,2],[-1,2],[-1,1],[-1,0],[-1,-1]] },
  coast:{ name:'Coast road', pts:[[4,3],[4,2],[4,1],[4,0],[4,-1],[4,-2],[4,-3],[4,-4],[3,-4],[2,-4],[1,-4],[0,-4],[-1,-4],[-2,-4],[-3,-4],[-4,-4],[-4,-3],[-4,-2],[-4,-1],[-4,0],[-4,1],[-4,2],[-4,3],[-4,4],[-3,4],[-2,4],[-1,4],[0,4],[1,4],[2,4],[3,4],[4,4]] },
};
const CHALLENGES = [
  { id:'slider', name:'Sideways', stat:'drift', goal:20000, cash:1500, text:'Bank 20,000 drift points' },
  { id:'close', name:'Close shave', stat:'near', goal:40, cash:1200, text:'Pass 40 cars within a whisker at speed' },
  { id:'flyer', name:'Frequent flyer', stat:'air', goal:15, cash:1200, text:'Spend 15 seconds in the air' },
  { id:'thief', name:'Borrowed, honest', stat:'stolen', goal:8, cash:1000, text:'Take 8 cars from the street' },
  { id:'rammer', name:'Fender bender', stat:'rams', goal:10, cash:2000, text:'Ram police cars 10 times' },
  { id:'slip', name:'Never here', stat:'escapes', goal:5, cash:2500, text:'Escape the police 5 times' },
  { id:'shells', name:'Beachcomber', stat:'shells', goal:20, cash:4000, text:'Find all 20 golden shells' },
  { id:'fast', name:'Blur', stat:'top', goal:250, cash:3000, text:'Reach 250 km/h' },
  { id:'miles', name:'Sunday driver', stat:'km', goal:60, cash:2000, text:'Drive 60 km' },
];
