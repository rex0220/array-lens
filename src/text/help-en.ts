import type { HelpTexts } from './help';

// 使い方の案内（英語）。形と、書く決まりは help-ja.ts と同じ。

export const helpEn: HelpTexts = {
  open: 'Help',
  title: 'How to use Array Lens',
  close: 'Close',
  tabList: 'Help topics',
  tabs: { start: 'Start here', screen: 'The screen', moving: 'Moving it', words: 'Terms', uses: 'Uses', about: 'About the calculation' },
  readme: 'More details (README)',
  newTab: '(opens in a new tab)',
  start: {
    intro: 'Array Lens lets you step the waves of a row of small antennas forward and back, to see why an antenna that does not move can steer its beam. The calculation is kept simple so that you can see how it works, so it cannot be used to design a real antenna.',
    before: 'You can follow these steps from the first screen. If [Steer to 30°] is already chosen, start by choosing another experiment.',
    steps: [
      ['Choose [Steer to 30°] under [Experiment].', 'The 8 elements send their waves with a step of 90° from each to the next. The crests line up toward 30°, to the right of straight ahead. Orange is a crest, and dark blue is a trough.'],
      ['Press [Start at 1].', 'Only 1 element is sending now. Its waves spread in circles, and [Beam direction] under [Meters] is [none]. One element alone cannot choose a direction. [Section] is set to [Add element], so each [Step ▶] from here adds 1 more.'],
      ['Press [Step ▶] 7 times.', 'The elements join in one at a time, and the waves toward 30° gather into a narrower and narrower beam. [Beam width] is 90.0° with 2 elements, 30.9° with 4 and 14.8° with 8.'],
      ['Press [◀ Step Back], and then [Step ▶].', 'It goes back to 7 elements, and then to 8 again. Every value is the same as before.'],
      ['Choose [Arrow sum] above the figure, and [Beam] next to it.', 'Each thin arrow is the wave of 1 element. The path toward 30° is shorter for the elements on the right, and they send their waves later by just that much. The two cancel out, so the 8 arrows line up straight and their sum is as long as it can be.'],
      ['Then choose [Cancels out].', 'Now you are looking toward 14.5°. Each arrow turns by 45°, and the chain makes a loop back to where it started, so the sum is [about 0]. In this direction, the waves cancel out.'],
      ['Choose [Pattern] above the figure, and move [Target angle] to +45°.', 'The beam now points 45° to the right. The antenna has not moved. Only the step between the waves has changed: [Phase step] is now 127.3°.'],
      ['Choose [The moment it switches] under [Experiment], and press [▶ Run]. After a few seconds, press [⏸ Pause].', 'The large figure goes back to [Wave figure], and the motion starts just as a beam straight ahead is switched to a beam toward 30°. When paused, a dotted line shows the front of the new waves. Beyond it, the old waves are still heading straight ahead.'],
      ['Press [Reset], and then press [Step ▶] 8 times.', '[Section] is set to [1 period], so with each press, the new waves go 1 wavelength farther. After 8 presses, the waves near the antenna head toward 30°, while those farther out still head straight ahead. Waves that have already left cannot be bent.'],
      ['Press [⛶ Just watch] above the figure.', 'The wave figure fills the whole page, and the beam keeps changing direction. [Back (Esc)] takes you back.'],
    ],
    notes: [
      'Nothing stops while this guide is open. Close it to try something, and it opens again where you left off.',
      'On a narrow screen, press [More controls] to see [Speed], [Reset], [Spacing], [Elements], [Sending] and [Look toward].',
      'If your device is set to reduce motion, [⛶ Just watch] shows [Mean strength] instead of waves.',
    ],
    experiments: {
      heading: 'What to look for in the 8 experiments',
      rows: [
        ['[Straight ahead]', 'The 8 elements send their waves together, with no step between them.', 'Look for: straight ahead, the paths from all the elements are equally long, so crest falls on crest. Move [Target angle], and the beam turns while the antenna stays still. At the start, [Beam width] is 12.8°. There is also a weak [Side lobe] in other directions, −12.8 dB at the strongest.'],
        ['[Steer to 30°]', 'The same antenna, with a [Phase step] of 90°.', 'Look for: the beam goes where the difference in path and the phase step cancel out exactly. Add the elements from 1, and waves that spread in circles gather into a narrow beam. A beam steered to the side is wider: 14.8°.'],
        ['[Spacing too wide]', '4 elements stand 1.20 wavelengths apart.', 'Look for: besides straight ahead, there is a beam of the same strength 56.4° to each side. With [Spacing] at 0.50, only the beam straight ahead is left.'],
        ['[Cancel the front]', '2 elements send their waves 180° apart.', 'Look for: straight ahead, crest meets trough and they cancel out. The waves are strongest directly to the sides, toward −90° and +90°. The beam goes past the edge of the figure, so [Beam width] reads [undefined]. Move [Phase step] back to 0°, and the waves are strongest straight ahead.'],
        ['[The moment it switches]', 'While the waves are being sent, a beam straight ahead is switched to a beam toward 30°.', 'Look for: after 8 periods, you see the new beam toward 30° at 5 wavelengths from the antenna, but still the old beam straight ahead at 16 wavelengths. Waves that have already left cannot be bent. Nothing has to move, so the only wait is for the waves to travel.'],
        ['[Change the frequency]', '12 elements stand 0.45 wavelengths apart, and the beam points 45° to the right.', 'Look for: raise [Frequency] to +20%. The [Phase step] stays the same, but the beam moves from 45° to 36.1°, closer to straight ahead. The wavelength gets shorter, so the same difference in path shifts the waves more. [Strength now, original direction] drops to −10.9 dB.'],
        ['[Weaken the side lobes]', 'The same 8 elements as [Straight ahead], with the ones at both ends made weaker.', 'Look for: lower [Edge strength] to 40%, and the strongest [Side lobe] drops from −12.8 dB to −25.1 dB. In return, the beam widens from 12.8° to 15.3° and gets 3.6 dB weaker.'],
        ['[Focus on a nearby spot]', '12 elements stand 0.60 wavelengths apart, aimed straight ahead.', 'Look for: set [Focus distance] to 8 wavelengths, and the crests line up at one spot 8 wavelengths away. The strength there rises from −10.0 dB to 0.0 dB, about 10 times. In return, very far away, it drops from 0.0 dB to −10.0 dB.'],
      ],
      note: 'Each experiment starts paused, and the large figure, [Look toward], the part of [Details] and [Section] all change to suit it.',
    },
  },
  screen: [
    {
      heading: 'Explanation and figures',
      rows: [
        ['[What is happening]', 'Explains what is going on now, using the calculated values. Except while switching, the last paragraph is about the arrows for [Look toward].', 'While the settings and [Look toward] are as the experiment started, what to look for is written just below the title (for the switching experiment, only at the moment of the switch). The part about the arrows is left out then. To read it, choose [Arrow sum] as the large figure.'],
        ['[Wave figure]', 'The waves seen from above. The elements stand along the bottom, and the figure covers 27 wavelengths across and 20 wavelengths out, counted at the original frequency. Changing the frequency does not change this area or where the elements are. In [Waves], orange is a [crest], dark blue is a [trough], and a white line is the [top of a crest]. In [Mean strength], a larger amplitude is brighter.', 'The hands below show how far each element’s wave is shifted. Straight up is a crest, and the difference between neighboring hands is the [Phase step]. The length of a hand shows the strength of its element. An element with an empty ring is not sending.', 'While the waves are focused nearby, a ring marks the [focus]. The thin half circle is as far from the middle of the array as the focus is. If the focus is outside the figure, you see [focus is out this way] in that direction.'],
        ['[Pattern]', 'When the waves are not focused nearby, this is the strength in each direction, far enough away. Straight ahead is up. The outer circle is 0 dB, and each circle inside it is 10 dB weaker. 0 dB is the strength with every element at 100% and all of them in line. Lowering the edge strength does not change this.', 'While switching, a dashed line shows the pattern before the switch. When you change the frequency, the dashed line shows the pattern at the original frequency. When you weaken the elements, it shows the pattern with every element at 100%. When you do both, it shows the pattern at the original frequency with every element at 100%.', 'While the waves are focused nearby, the figure shows the strength in each direction at the [Focus distance] instead. The dashed line then shows the strength at the same distance with focusing turned off and the other settings unchanged.'],
        ['[Arrow sum]', 'A thin arrow is the [wave of 1 element], shorter for a weaker element. The thick arrow is the [sum of the waves]. The longer the thick arrow, the stronger the waves in that direction.', 'Below it, the difference between neighboring arrows is split into the path and the phase step. When these two cancel out, the arrows line up straight.', 'While the waves are focused nearby, these are the arrows of the waves that arrive at the [Focus distance]. If 3 or more elements are sending, the phase step varies from element to element, so see the differences under [Elements].'],
      ],
      note: 'Choose one figure to see large. The other two are shown small (not on a narrow screen). All the figures show the same settings at the same time.',
    },
    {
      heading: 'The direction you look',
      rows: [
        ['[Look toward]', 'The direction in which the arrows are added up. The figures show it as a yellow dashed line. Choose it with the slider, or by pressing the large [Wave figure] or [Pattern].'],
        ['[Beam], [Cancels out], [Side lobe]', 'These are above [Pattern] and [Arrow sum]. The direction you choose is followed even when you change the settings. When the settings give no [Cancels out] or [Side lobe], you cannot press it.'],
      ],
    },
    {
      heading: 'Values',
      rows: [
        ['[Meters]', '[Beam direction], [Phase step], [Beam width], [Side lobe], [Beams elsewhere] and [Look strength]. While switching, the first three are shown both before and after the switch.', 'They are all values at the current frequency.'],
        ['[Values]', '[Waves line up toward] (every such direction), [Strongest side lobe], [Strength edging in], [Forms a beam within the wave figure], [Array width] and [Target angle]. When the calculated phase step goes past ±180°, you also see [Phase step before wrapping].', '[Array width] is counted in wavelengths at the original frequency, and [Target angle] is the direction at the original frequency. The rest are values at the current frequency.'],
        ['[Elements]', 'Where the arrow of each element points, for [Look toward]. [Path] plus [Phase] gives [Arrow].'],
        ['[Switch]', 'This is where you switch the direction of the beam. The next tab, “Moving it”, tells you how.'],
        ['[Freq.]', 'This is where you change the frequency. [Original direction], [Direction now], [Moved by] and [Strength now, original direction] show how the beam shifts.'],
        ['[Strength]', 'This is where you weaken the elements at both ends. Bars show the strength of each element. [Beam strength], [Beam width], [Side lobe] and [Below the beam] are compared between [All at 100%] and [Now].', '[Below the beam] is the strength of the side lobe compared with that of the beam.'],
        ['[Focus]', 'This is where you focus the waves on a nearby spot. Bars for each element show what is [Sent earlier to focus]. The strengths [At the focus] and [Very far away] are compared between [Unfocused] and [Now]. Below them are the [Width across] and [Depth] of the spot.'],
      ],
    },
  ],
  moving: [
    {
      heading: 'Forward and back',
      rows: [
        ['[▶ Run], [⏸ Pause]', 'Starts and stops the motion. The two take turns in the same place.'],
        ['[Speed]', 'How many periods go by in a second: [1/4], [1/2] or [1].', 'These are periods at the original frequency, so the crests cross the figure at the same speed whatever the frequency is. The time shown is counted in periods at the current frequency.'],
        ['[Step ▶]', 'Goes forward by the [Section] you chose, and stops there.'],
        ['[Section]', '[Add element] makes one more element send. [1/16 period] is for following the waves closely. [1 period] can be chosen only while switching, because settled waves repeat after 1 period.'],
        ['[Start at 1]', 'Goes back to 1 sending element. It appears when [Section] is set to [Add element].'],
        ['[◀ Step Back]', 'Goes back to the state before. It also undoes a change to the settings. Moving a slider counts as one change, from pressing it to letting go. A run counts as one up to where you paused it, but while switching it goes back 1 period at a time.'],
        ['[Reset]', 'Goes back to how the experiment started, and stops. It does not change which figure you see or how. [◀ Step Back] undoes it.'],
      ],
    },
    {
      heading: 'Steering the beam',
      rows: [
        ['[Target angle]', 'Where you want the beam to point at the original frequency. Straight ahead is 0°, right is + and left is −. The [Phase step] is calculated from it. Changing the frequency leaves them as they are.'],
        ['[Phase step]', 'How far the wave of each element is shifted from its neighbor’s. If you move this one, the direction of the beam is calculated instead. [Target angle] then shows the direction at the original frequency.'],
        ['[Spacing]', 'How far apart neighboring elements are, in wavelengths at the original frequency. Wider spacing gives a narrower beam, but if it is too wide, beams of the same strength appear in other directions.'],
        ['[Elements]', 'How many elements the array has. When all of them are sending, more elements give a narrower beam.'],
        ['[Sending]', 'How many of them are sending now, starting from the left end.'],
      ],
      note: 'You can move any slider while it is running. The arrow keys work too.',
    },
    {
      heading: 'Switching, and watching the waves travel',
      rows: [
        ['[Switch to]', 'This is under [Switch] in [Details]. Choose where the beam should point next.'],
        ['[Switch and run]', 'Keeps sending, changes the phase step of all the elements at once, and starts the motion. It starts only at the original frequency, and not toward an angle that gives the same [Phase step] as now. It works with any [Edge strength].'],
        ['[Send from all]', 'A switch cannot start while only some of the elements are sending. This button appears then, and makes the rest send too.'],
        ['When paused', 'A dotted line shows the front of the new waves. In the band without white lines, old and new waves are mixed.'],
        ['The end', 'The switch ends when the new waves have reached every part of the figure. Changing a setting on the way also ends it.'],
      ],
    },
    {
      heading: 'Changing the frequency',
      rows: [
        ['[Frequency]', 'This is under [Freq.] in [Details]. You can lower or raise the frequency by up to 20% of its original value. The [Phase step] stays the same, but a beam steered to the side shifts its direction.'],
        ['[Back to 0%]', 'Goes back to the original frequency. If it is running, it keeps running. While the frequency is changed, this button is also under [Switch].'],
      ],
    },
    {
      heading: 'Weakening the elements at both ends',
      rows: [
        ['[Edge strength]', 'This is under [Strength] in [Details]. You can lower the amplitude of the elements at both ends from 100% to 20%. The other elements get smoothly stronger toward the middle. The [Phase step] and the direction of the beam stay the same.'],
        ['[Back to 100%]', 'Makes every element equally strong again. If it is running, it keeps running.'],
      ],
    },
    {
      heading: 'Focusing on a nearby spot',
      rows: [
        ['[Focus distance]', 'This is under [Focus] in [Details]. The crests line up at one spot toward [Target angle], 4 to 20 wavelengths from the middle of the array. The right end is [Far], the usual beam aimed far away. While the waves are focused, [Target angle] and [Focus distance] set how each element is shifted, so you cannot change [Phase step] or [Frequency], or start a switch.'],
        ['[Back to far]', 'Stops focusing, and aims far away again. If it is running, it keeps running. While the waves are focused, this button is also under [Freq.] and [Switch].'],
        ['[Use target angle]', 'The array cannot focus while [Phase step] sets the direction. This button appears then, and sets the direction again with the angle nearest to the beam at the original frequency. If there is no beam, or there is one on each side, the angle becomes 0°.'],
      ],
    },
    {
      heading: 'Just watching',
      rows: [['[⛶ Just watch]', 'This is above the large [Wave figure]. The wave figure fills the whole page, and the beam keeps changing direction. It uses the speed you chose, and [Waves] or [Mean strength], whichever you chose. Even if you have changed the frequency or weakened the elements, it runs at the original frequency with every element at 100%. Even if the waves are focused nearby, the beam is aimed far away.', 'The label and the button fade if you leave them alone, and come back when you move the mouse or touch the screen. [Back (Esc)] takes you back to where you were, paused.']],
    },
    {
      heading: 'Showing it to others',
      rows: [['[Copy URL]', 'Copies a URL that opens your settings at the same time, with the same figure. On a narrow screen, it is the button with a chain on it. A switch that is under way and [Look toward] are included. The language and [Speed] stay as set by the person who opens it. The page opens paused.']],
    },
    {
      heading: 'What reloading clears',
      rows: [
        ['After reloading', 'Closing or reloading the page takes you back to the start of [Straight ahead]. If you opened a shared URL and have not moved or changed anything since, you go back to what the URL shows. To keep what you have, use [Copy URL].'],
        ['Kept without a URL', 'Japanese or English. It is remembered if your browser allows storage.'],
      ],
    },
  ],
  words: [
    {
      heading: 'Waves',
      rows: [
        ['Wavelength, period', 'The wavelength is the length from a crest to the next one. The period is the time of one swing. In 1 period, a wave goes just 1 wavelength.'],
        ['Frequency', 'How many times a wave swings in a second. The higher it is, the shorter the period and the wavelength.'],
        ['Crest, trough', 'Where the wave is above 0, and where it is below 0. Crest on crest makes the waves stronger, and crest on trough cancels them.'],
        ['Phase step', 'How far a wave is shifted from the wave of the neighboring element. It is an angle: 360° is a shift of exactly 1 period.'],
        ['Amplitude, strength', 'The amplitude is the size of the swing. The strength goes with the square of the amplitude: 2 times the amplitude is 4 times the strength.'],
        ['dB (decibel)', 'A way to write how many times stronger or weaker something is. −3 dB is about a half, −10 dB is 1/10, and −20 dB is 1/100. Here, 0 dB is the strength with every element at 100% and all the waves in line.'],
      ],
    },
    {
      heading: 'Antennas',
      rows: [
        ['Element', 'One of the small antennas that send waves.'],
        ['Array', 'Elements standing in a straight line, equally far apart. [Array width] is the length from the element at one end to the element at the other.'],
        ['Strength of an element, edge strength', 'The strength of an element is the amplitude of the wave it sends, with the strongest as 100%. The edge strength is that of the elements at both ends. A strength in dB is a different thing: it is what the waves add up to.'],
        ['Phased array', 'An antenna that steers its beam by shifting the wave of each element. This is what you see here.'],
        ['Switching', 'Changing the phase step of all the elements at the same time while they keep sending.'],
      ],
    },
    {
      heading: 'Beams',
      rows: [
        ['Beam (main lobe)', 'The strongest bundle of waves, where the crests line up.'],
        ['Beam width', 'The angle between the points on each side where the strength drops to half of the middle of the beam (about −3 dB). The smaller it is, the narrower the beam.'],
        ['Side lobe', 'A weaker bundle of waves in another direction than the beam. When all the elements are sending, the weaker the ones at both ends are, the weaker it gets. In return, the beam gets wider. While the waves are focused nearby, strong waves that go in other directions because the spacing is too wide are counted here, too. So weakening the elements at both ends does not always make the strongest side lobe weaker.'],
        ['Grating lobe', 'When the spacing is too wide, a beam of the same strength that appears in another direction. [Meters] shows it as [Beams elsewhere].'],
        ['Null', 'A direction in which all the waves cancel out and the strength is 0.'],
        ['Radiation pattern', 'The strength in each direction, far enough away from the antenna.'],
        ['Beam squint', 'When the frequency changes, a beam steered to the side points in a different direction, even though the phase step stays the same. A beam straight ahead does not move.'],
        ['Focus, focus distance', 'The focus is the one spot where the crests are made to line up. The focus distance is how far it is from the middle of the array, in wavelengths at the original frequency. You aim at one spot, but the strong area has a size, and it is usually longer away from the array than across.'],
      ],
    },
  ],
  uses: [
    {
      heading: 'Where it is used',
      lead: 'These are real examples of steering a beam by shifting waves. Real equipment is far more complex than this tool, so what is the same and what is different are listed separately.',
      rows: [
        ['Mobile phone base stations (high 5G frequencies)', 'They send narrow beams toward set directions in turn, to find which direction gets through well.', 'The same: the beam switches direction just by changing how the waves are shifted.', 'Different: the elements are placed in rows and columns. Here, there is only a single row. Reflections from buildings and so on are not calculated here, either.', 'Try: choose [The moment it switches], and press [▶ Run]. The beam changes to another direction while the antenna stays still.'],
        ['Ground antennas for satellites', 'They keep a beam on a satellite as it moves across the sky.', 'The same: the beam is aimed again without moving the antenna.', 'Different: when a real flat antenna stays still, the farther the beam is steered from straight ahead, the weaker it gets, even at the same total power. Here, it only gets wider, not weaker. Some antennas are moved mechanically instead, and some use the two methods together.', 'Try: choose [Steer to 30°], and move [Target angle] up to +45°. [Beam width] grows from 14.8° to 18.4°.'],
        ['Weather radar', 'It scans rain clouds from bottom to top in a short time.', 'The same: the beam moves up and down without tilting the antenna.', 'Different: to face left or right, the radar in the source is turned mechanically. From the waves it receives, many narrow beams are worked out by calculation.', 'Try: choose [Straight ahead], and move [Target angle] from 0° to +45°. Think of the right of the figure as higher in the sky.'],
        ['Ultrasound of the heart', 'It looks at a wide, fan-shaped area through the narrow gap between the ribs.', 'The same: the beam changes direction step by step, while the part held against the body stays still. The waves can also be focused on a nearby spot.', 'Different: it uses sound, not radio waves. Both to steer and to focus, the waves are delayed by a set time, not shifted by a set angle. The picture is made from the sound that comes back.', 'Try: choose [Straight ahead], and move [Target angle] from −45° to +45°. Then choose [Focus on a nearby spot], and move [Focus distance] to the left from [Far] at the right end.'],
      ],
      note: 'Receiving is not calculated here. For the same antenna with no electronics in it, the directions where it sends strongly are also the directions where it is sensitive when receiving.',
    },
    {
      heading: 'Find an experiment by problem',
      lead: 'These are problems with real antennas whose causes you can see here. In a real antenna, other causes can lead to the same problem. This is not a tool for finding faults.',
      rows: [
        ['Waves go out just as strongly in a direction you did not aim at', 'The spacing of the elements is too wide for the wavelength.', 'Try: [Spacing too wide]'],
        ['Weak waves leak out in other directions', 'These are side lobes. They get weaker when you weaken the elements at both ends, but the beam gets wider and weaker.', 'Try: [Weaken the side lobes]'],
        ['The beam is too wide to aim well', 'With few elements, the array is narrow and the beam is wide.', 'Try: choose [Steer to 30°], and press [Start at 1]. Each press of [Step ▶] adds an element, and the beam gets narrower.'],
        ['The beam shifts when the frequency changes', 'The waves are shifted by a set angle to steer the beam away from straight ahead. When the wavelength changes, the direction where the crests line up changes, too.', 'Try: [Change the frequency]'],
        ['Nothing gets through in a certain direction', 'The waves cancel out in that direction.', 'Try: [Cancel the front]'],
      ],
    },
    {
      heading: 'Sources',
      rows: [
        ['How it works, and receiving', 'A. B. Smolders et al., “Modern Antennas and Microwave Circuits” (January 2022 version)'],
        ['Focusing nearby', 'H. Zhang et al., “6G Wireless Communications: From Far-field Beam Steering to Near-field Beam Focusing” (version 3, December 2022)'],
        ['Base stations', 'M. Giordani et al., “A Tutorial on Beam Management for 3GPP NR at mmWave Frequencies” (2019)'],
        ['Satellites', 'G. Amendola et al., “Low-Earth Orbit User Segment in the Ku and Ka-Band”, IEEE Microwave Magazine (2023)'],
        ['Radar', 'H. Hanado et al., “Development of Multi-Parameter Phased Array Weather Radar (MP-PAWR)”, NICT (2019, in Japanese)'],
        ['Ultrasound', '“Sector scan”, a teaching page of the University of Oslo, and J. A. Kisslo et al., “Dynamic cardiac imaging using a focused, phased-array ultrasound system”, The American Journal of Medicine (1977)'],
      ],
      note: 'The links are in “More details (README)” below.',
    },
  ],
  about: [
    {
      heading: 'What is calculated',
      rows: [
        ['The wave of each element', 'At every point of the figure, the wave of each element is worked out from its path and the time, and they are added up. The shape of the beam is not given in advance. It is what the sum comes to.'],
        ['One calculation for everything', 'The figures, the values and the numbers in the explanation all come from the same calculation with the same settings.'],
        ['How much to shift', 'Toward the target angle, the paths of neighboring elements differ by spacing × sin(target angle), in wavelengths at the original frequency. Each wave is shifted by that much, with 1 wavelength as 360°.'],
        ['Changing the frequency', 'The waves are still shifted by the original amount. But when the wavelength changes, the same difference in path shifts the waves by a different amount. They cancel out in a different direction, so the beam moves.'],
        ['Lowering the edge strength', 'The waves are still shifted by the original amount. Only the arrows to add get shorter. The total power sent to the elements drops too. With 8 elements and an edge strength of 40%, it is 49% of what it is with every element at 100%. This is most of the reason why the beam gets 3.6 dB weaker.', 'Compared at the same total power, the beam gets only about 0.5 dB weaker (for radio waves that spread in all directions of space, at a spacing of 0.50). The screen does not show this comparison.'],
        ['Beams in other directions', 'When the spacing is too wide, lowering the edge strength does not remove the beams in other directions. All the beams get weaker by the same amount, so the difference between them stays the same. To remove them without changing the direction or the frequency, make the spacing narrower.'],
        ['Focusing on a nearby spot', 'To line up the crests at the focus, the farther an element is from it, the earlier the element sends its wave. How much to shift is worked out for each element from its path to the focus, again with 1 wavelength as 360°. What is [Sent earlier to focus] is how much earlier that is than when aiming far away.'],
        ['Switching', 'After a switch, the new waves spread from each element at 1 wavelength per period. Where they have not arrived yet, the old waves remain.'],
      ],
    },
    {
      heading: 'What is not calculated',
      rows: [
        ['Real products', 'This does not reproduce any real antenna or satellite, and it is not a tool for designing antennas.'],
        ['The direction of an element', 'A real element sends more strongly in some directions than in others. Here, every element sends equally in all directions.'],
        ['Elements affecting each other', 'In a real antenna, nearby elements affect each other’s waves. Here, each element sends its wave regardless of the others.'],
        ['Polarization', 'This is the direction in which a radio wave swings. No difference is made here.'],
        ['Reflection', 'Waves bouncing off the ground or buildings are left out.'],
        ['Receiving', 'Only sending is calculated, not receiving.'],
        ['Setting each element on its own', 'You can change [Edge strength], but the strength of the other elements comes from a fixed formula. They get smoothly stronger toward the middle.'],
        ['Several frequencies together', 'You can change the frequency, but only 1 frequency is sent at a time.'],
        ['More than one focus, or one that keeps moving', 'There is only one focus. How new waves spread when you change the focus is not calculated, and neither is a change of frequency while the waves are focused.'],
        ['Arrays with several rows', 'The elements always stand in a single straight line.'],
      ],
    },
    {
      heading: 'How the real thing differs',
      rows: [
        ['Getting weaker', 'The waves are calculated as spreading over a flat plane, so the amplitude falls with the square root of the distance. Real radio waves spread in all directions of space, and fall with the distance.'],
        ['Color far away', 'In the [Wave figure], the loss with distance is made up for, so that you can see the beam far away too.'],
        ['Color near an element', 'Very near an element, the color stops at its deepest or its brightest.'],
        ['Wave figure and pattern', 'When the waves are not focused nearby, [Pattern] shows the strength far enough away. The [Wave figure] covers a nearer range, so they are not the same. If the array is wide, the waves may not gather into a beam within the figure.'],
        ['Behind the antenna', 'The elements send in all directions, so a beam of the same shape also goes out behind. The figures show only the front.'],
        ['Changing a setting', 'Except for a switch, changing a setting changes the whole figure at once to the settled waves. In a real antenna, the change spreads at the speed of the waves.'],
        ['Time to shift the phase', 'The phase step changes in an instant here. In a real antenna, the parts that shift the phase also take a little time.'],
        ['The mean while switching', 'While switching, [Mean strength] is the mean if the waves now arriving went on as they are. It is not the mean over the last period.'],
        ['Frequency, phase step and strength', 'The phase step and the strength of the elements stay the same when the frequency changes. In a real antenna, they change a little.'],
        ['Carrying a signal', 'A signal for communication covers a range of frequencies, and the beam points in a slightly different direction at each of them. This matters more when the beam is steered far to the side, or when the antenna is large and its beam is narrow.', 'If each wave is delayed by a set time, instead of being shifted by a set angle, the direction does not depend on the frequency. That method is not calculated here.'],
        ['Small errors in strength and phase', 'The strength and the phase step of each element are taken to be set exactly as chosen. In a real antenna, there are small errors, so the side lobes do not get as weak as calculated.'],
        ['How strong the side lobes are', 'In a real antenna, strong side lobes let in more unwanted radio waves from other directions. That is why the strength of the side lobes is often a guide when an antenna is designed. Receiving is not calculated here.'],
      ],
    },
    {
      heading: 'When the waves are focused nearby',
      rows: [
        ['How strengths are compared', 'The loss with distance is made up for before comparing. Without that, the strongest place is usually nearer than the focus. When [Focus on a nearby spot] is focused 8 wavelengths away, it is about 6.5 wavelengths away, with the loss used here.'],
        ['Only nearby spots', 'Focusing on a spot that is far enough away is almost the same as aiming far away. The wider the array, the farther away it can focus. For the array of [Straight ahead], focusing 8 wavelengths away changes the strength there by only 0.9 dB.'],
        ['Out of the figure', 'The elements stand in a single row, so the waves are squeezed only across the figure. They do not gather in the direction perpendicular to the figure.'],
        ['How each wave weakens', 'The paths differ from element to element, so each wave weakens by a slightly different amount. [Pattern] and [Arrow sum] leave this out. When [Focus on a nearby spot] is focused 8 wavelengths away, including it changes the strongest [Side lobe] by only about 0.2 dB. The shorter the [Focus distance], the larger the difference.'],
        ['Weak waves left in the wave figure', 'The [Wave figure] does include how each wave weakens. So even in a direction where [Arrow sum] shows that the waves cancel out, weak waves may be left in the [Wave figure].'],
      ],
    },
    {
      heading: 'How fast it really is',
      rows: [
        ['Radio waves at 10 GHz', '1 period is 0.1 nanoseconds (1/10,000,000,000 of a second), and 1 wavelength is about 3 cm.'],
        ['Speed on the screen', 'With [Speed] at [1], you see waves of 10 GHz at 1/10,000,000,000 of their real speed.'],
        ['8 periods after a switch', 'Only 0.8 nanoseconds have passed. In that time, the waves go about 24 cm.'],
      ],
      note: '10 GHz is only an example, to give you an idea. Lengths are counted in wavelengths and time in periods, so the figures are the same whatever the original frequency is.',
    },
    {
      heading: 'Values with a source, and placeholders',
      rows: [
        ['Speed of light', '299,792,458 m/s, from the 9th edition of “The International System of Units (SI)” by the BIPM. It gives the lengths under “How fast it really is”.'],
        ['On top of an element (placeholder)', 'Right on top of an element, the amplitude would grow without limit, so 0.05 wavelengths are added to the distance when the amplitude is worked out (wavelengths at the original frequency). This value was chosen for the look of the figure, not measured on a real antenna. It is not used for [Pattern] or [Arrow sum].'],
      ],
    },
  ],
};
