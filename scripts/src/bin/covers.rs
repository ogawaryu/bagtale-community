//! Draws the story covers used when a trip has no photo: twenty 128×72 pixel-art scenes of Brazil
//! (ten places, by day and at sunset), written as PNGs to the app's
//! `public/covers/`. The app picks one per story by its slug (`frontend/src/lib/covers.ts`).
//!
//! Run from the repository root: `cargo run --manifest-path scripts/Cargo.toml --bin covers`.
//! The drawing is deterministic: running it again writes the same files.

use anyhow::{Context, Result};
use std::path::Path;

const W: usize = 128;
const H: usize = 72;
const OUT_DIRS: [&str; 1] = ["frontend/public/covers"];

type Rgb = [u8; 3];

const fn hex(value: u32) -> Rgb {
    [(value >> 16) as u8, (value >> 8) as u8, value as u8]
}

fn mix(a: Rgb, b: Rgb, t: f32) -> Rgb {
    let t = t.clamp(0.0, 1.0);
    [0, 1, 2].map(|i| (a[i] as f32 + (b[i] as f32 - a[i] as f32) * t).round() as u8)
}

/// 2×2 ordered dither thresholds, so gradients come out in pixel bands.
const BAYER: [f32; 4] = [0.125, 0.625, 0.875, 0.375];

/// Day or sunset: the sky, the sun and a warm tint over everything on the ground.
struct Light {
    sky_top: Rgb,
    sky_bottom: Rgb,
    sun: Rgb,
    /// The sun's height (0 top, 1 horizon).
    sun_height: f32,
    tint: Option<(Rgb, f32)>,
    sea: Rgb,
    sea_light: Rgb,
}

const DAY: Light = Light {
    sky_top: hex(0x4f9fd8),
    sky_bottom: hex(0xbfe4f2),
    sun: hex(0xf7d154),
    sun_height: 0.18,
    tint: None,
    sea: hex(0x2f8fb0),
    sea_light: hex(0x9fe3e6),
};

const SUNSET: Light = Light {
    sky_top: hex(0x3b3a74),
    sky_bottom: hex(0xf3a35c),
    sun: hex(0xffd27a),
    sun_height: 0.72,
    tint: Some((hex(0x4a2d4f), 0.32)),
    sea: hex(0x5a5b8f),
    sea_light: hex(0xf6b779),
};

struct Canvas {
    pixels: Vec<Rgb>,
    light: &'static Light,
}

impl Canvas {
    fn new(light: &'static Light) -> Self {
        Self {
            pixels: vec![[0; 3]; W * H],
            light,
        }
    }

    /// A ground colour under this light.
    fn k(&self, color: u32) -> Rgb {
        let color = hex(color);
        match self.light.tint {
            Some((tint, amount)) => mix(color, tint, amount),
            None => color,
        }
    }

    fn px(&mut self, x: i32, y: i32, color: Rgb) {
        if (0..W as i32).contains(&x) && (0..H as i32).contains(&y) {
            self.pixels[y as usize * W + x as usize] = color;
        }
    }

    fn rect(&mut self, x: i32, y: i32, w: i32, h: i32, color: Rgb) {
        for yy in y..y + h {
            for xx in x..x + w {
                self.px(xx, yy, color);
            }
        }
    }

    /// A vertical gradient in `bands` dithered steps.
    fn gradient(&mut self, y0: i32, y1: i32, top: Rgb, bottom: Rgb, bands: f32) {
        for y in y0..y1 {
            let t = (y - y0) as f32 / ((y1 - y0 - 1).max(1)) as f32;
            for x in 0..W as i32 {
                let v = t * bands;
                let step =
                    v.floor() + f32::from(v.fract() > BAYER[((y & 1) * 2 + (x & 1)) as usize]);
                self.px(x, y, mix(top, bottom, step / bands));
            }
        }
    }

    fn sky(&mut self, horizon: i32) {
        let (top, bottom) = (self.light.sky_top, self.light.sky_bottom);
        // Below the horizon too, so no pixel is left unpainted between the layers.
        self.rect(0, horizon, W as i32, H as i32 - horizon, bottom);
        self.gradient(0, horizon, top, bottom, 5.0);
        let sun_y = (self.light.sun_height * horizon as f32) as i32;
        let sun = self.light.sun;
        self.disc(100, sun_y, 6, sun);
        if self.light.tint.is_some() {
            // A glow around the low sun.
            for y in sun_y - 9..sun_y + 9 {
                for x in 86..115 {
                    let d = (((x - 100) * (x - 100) + (y - sun_y) * (y - sun_y)) as f32).sqrt();
                    if d > 6.5 && d < 9.0 && (x + y) % 2 == 0 && y < horizon {
                        let here = self.pixels[y as usize * W + x as usize];
                        self.px(x, y, mix(here, sun, 0.45));
                    }
                }
            }
        }
    }

    fn cloud(&mut self, x: i32, y: i32, w: i32) {
        let color = if self.light.tint.is_some() {
            hex(0xf7c0a0)
        } else {
            hex(0xf4f8fb)
        };
        let shade = mix(color, self.light.sky_top, 0.25);
        self.rect(x, y + 2, w, 2, shade);
        self.rect(x + 1, y + 1, w - 2, 2, color);
        self.rect(x + w / 4, y, w / 2, 2, color);
    }

    fn disc(&mut self, cx: i32, cy: i32, r: i32, color: Rgb) {
        for y in -r..=r {
            for x in -r..=r {
                if x * x + y * y <= r * r + r / 2 {
                    self.px(cx + x, cy + y, color);
                }
            }
        }
    }

    /// Ground from a skyline down to `bottom`: `height(x)` above `base`.
    fn ridge(&mut self, base: i32, bottom: i32, color: Rgb, height: impl Fn(f32) -> f32) {
        for x in 0..W as i32 {
            let top = base - height(x as f32).round() as i32;
            for y in top..bottom {
                self.px(x, y, color);
            }
        }
    }

    /// Water from `y0` to `y1` with light streaks.
    fn water(&mut self, y0: i32, y1: i32, seed: u32) {
        let (sea, light) = (self.light.sea, self.light.sea_light);
        self.gradient(y0, y1, mix(sea, light, 0.25), sea, 3.0);
        let mut rng = Rng(seed);
        for _ in 0..(y1 - y0) * 2 {
            let x = rng.below(W as u32) as i32;
            let y = y0 + 1 + rng.below((y1 - y0 - 1).max(1) as u32) as i32;
            let w = 2 + rng.below(5) as i32;
            self.rect(x, y, w, 1, mix(sea, light, 0.8));
        }
    }

    fn palm(&mut self, x: i32, base: i32, height: i32, lean: f32) {
        let trunk = self.k(0x8a5a32);
        let trunk_dark = self.k(0x6b4224);
        let mut top = (x, base);
        for i in 0..height {
            let dx = (lean * (i * i) as f32 / (height * height) as f32 * 6.0).round() as i32;
            let color = if i % 3 == 0 { trunk_dark } else { trunk };
            self.rect(x + dx, base - i, 2, 1, color);
            top = (x + dx, base - i);
        }
        let leaf = self.k(0x2f8a3b);
        let leaf_dark = self.k(0x1f6a2c);
        for (dir, droop, len) in [
            (-1, 0.18, 9),
            (1, 0.18, 9),
            (-1, 0.5, 7),
            (1, 0.5, 7),
            (0, 0.0, 3),
        ] {
            for j in 0..len {
                let fx = top.0 + 1 + dir * j;
                let fy = top.1 - 2 + (droop * (j * j) as f32 / 3.0) as i32
                    - if dir == 0 { j } else { 0 };
                self.px(fx, fy, leaf);
                self.px(fx, fy + 1, leaf_dark);
            }
        }
        self.rect(top.0, top.1 - 1, 3, 2, self.k(0x6b4224));
    }

    fn round_tree(&mut self, x: i32, base: i32, r: i32, leaf: u32) {
        self.rect(x, base - r - 2, 2, r + 2, self.k(0x6b4224));
        let leaf = self.k(leaf);
        let dark = mix(leaf, [0, 0, 0], 0.25);
        self.disc(x + 1, base - r - 3, r, dark);
        self.disc(x, base - r - 4, r - 1, leaf);
    }

    fn araucaria(&mut self, x: i32, base: i32, height: i32) {
        self.rect(x, base - height, 1, height, self.k(0x4a3322));
        let leaf = self.k(0x24563a);
        for (i, w) in [(0, 9), (2, 7), (4, 5)] {
            let y = base - height - i;
            self.rect(x - w / 2, y, w, 2, leaf);
        }
    }

    fn house(&mut self, x: i32, base: i32, w: i32, h: i32, wall: u32, trim: u32) {
        self.rect(x, base - h, w, h, self.k(wall));
        let roof = self.k(0xa8432c);
        for i in 0..4 {
            self.rect(x - 1 + i, base - h - 1 - i, w + 2 - i * 2, 1, roof);
        }
        let trim = self.k(trim);
        let mut wx = x + 1;
        while wx + 2 < x + w {
            self.rect(wx, base - h + 2, 2, 2, trim);
            wx += 4;
        }
        self.rect(x + w / 2 - 1, base - 3, 2, 3, trim);
    }
}

/// xorshift32: the same details every run.
struct Rng(u32);

impl Rng {
    fn next(&mut self) -> u32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        self.0
    }
    fn below(&mut self, n: u32) -> u32 {
        self.next() % n.max(1)
    }
}

fn beach(c: &mut Canvas) {
    c.sky(38);
    c.cloud(14, 8, 16);
    c.cloud(58, 14, 12);
    c.water(38, 58, 7);
    let sand = c.k(0xecd49a);
    let sand_dark = c.k(0xd8b877);
    c.ridge(56, H as i32, sand, |x| ((x - 64.0) / 30.0).sin() * 2.0);
    c.rect(0, 64, W as i32, 8, sand_dark);
    let foam = c.k(0xf4f8fb);
    c.ridge(55, 56, foam, |x| ((x - 64.0) / 30.0).sin() * 2.0 + 1.0);
    c.palm(18, 66, 26, 1.2);
    c.palm(30, 68, 20, 0.6);
    c.palm(108, 67, 24, -1.0);
    // A beach umbrella.
    let red = c.k(0xd9534f);
    for i in 0..5 {
        c.rect(
            68 - i * 2,
            56 + i,
            4 + i * 4,
            1,
            if i % 2 == 0 { red } else { c.k(0xf4f8fb) },
        );
    }
    c.rect(71, 61, 1, 6, c.k(0x6b4224));
}

fn sugarloaf(c: &mut Canvas) {
    c.sky(44);
    c.cloud(10, 10, 14);
    let rock = c.k(0x5d6b5a);
    let rock_light = c.k(0x7d8b6f);
    // Morro da Urca, then the Pão de Açúcar's tall dome.
    c.ridge(48, 56, rock, |x| {
        let urca = (16.0 - ((x - 40.0) / 2.2).powi(2)).max(0.0).sqrt() * 3.4;
        let loaf = (1.0 - ((x - 88.0) / 16.0).powi(2)).max(0.0).powf(0.45) * 34.0;
        urca.max(loaf)
    });
    c.ridge(48, 56, rock_light, |x| {
        (1.0 - ((x - 84.0) / 10.0).powi(2)).max(0.0).powf(0.5) * 30.0
    });
    let green = c.k(0x3c7a3a);
    c.ridge(50, 56, green, |x| 3.0 + ((x / 7.0).sin() * 2.0).abs());
    // The cable car.
    let line = c.k(0x2b2b2b);
    for x in 42..80 {
        let y = 34 - (x - 42) * 18 / 38 + ((x - 61) * (x - 61)) / 90;
        c.px(x, y, line);
    }
    c.rect(58, 28, 4, 3, c.k(0xd9534f));
    c.water(54, H as i32, 11);
    for (x, w) in [(4, 6), (12, 4), (18, 8), (30, 5)] {
        c.rect(x, 52, w, 2, c.k(0xe7e2d6));
    }
}

fn trail(c: &mut Canvas) {
    c.sky(40);
    c.cloud(30, 6, 18);
    let far = c.k(0x6f8fa0);
    let mid = c.k(0x4c7a6a);
    let near = c.k(0x3a6b3d);
    c.ridge(42, H as i32, far, |x| {
        12.0 + (x / 13.0).sin() * 6.0 + (x / 5.0).sin() * 1.5
    });
    c.ridge(50, H as i32, mid, |x| 10.0 + (x / 9.0 + 2.0).sin() * 5.0);
    c.ridge(60, H as i32, near, |x| 6.0 + (x / 17.0 + 1.0).sin() * 3.0);
    let path = c.k(0xc9a46a);
    for (y, x, w) in [
        (54, 70, 3),
        (57, 66, 4),
        (60, 60, 5),
        (63, 54, 6),
        (66, 50, 7),
        (69, 46, 9),
    ] {
        c.rect(x, y, w, 3, path);
    }
    for (x, b, h) in [(14, 60, 12), (26, 62, 9), (100, 58, 13), (114, 61, 10)] {
        c.araucaria(x, b, h);
    }
    // The hiker's flag at the top.
    c.rect(86, 34, 1, 6, c.k(0x2b2b2b));
    c.rect(87, 34, 4, 3, c.k(0xf2c14e));
}

fn pantanal(c: &mut Canvas) {
    c.sky(40);
    c.cloud(12, 9, 20);
    c.cloud(64, 5, 14);
    let far = c.k(0x5f8a4a);
    c.ridge(42, 46, far, |x| 2.0 + (x / 6.0).sin().abs() * 2.0);
    c.water(44, 58, 23);
    let grass = c.k(0x7da04a);
    let grass_dark = c.k(0x5f8a3a);
    c.ridge(60, H as i32, grass, |x| 2.0 + (x / 4.0).sin() * 1.0);
    let mut rng = Rng(5);
    for _ in 0..40 {
        let x = rng.below(W as u32) as i32;
        let y = 59 + rng.below(12) as i32;
        c.rect(x, y, 1, 2, grass_dark);
    }
    // An ipê amarelo.
    c.round_tree(102, 60, 8, 0xf2c230);
    // A tuiuiú standing in the water.
    let (white, black, red) = (c.k(0xf4f4f0), c.k(0x1b1b1b), c.k(0xc8312c));
    c.rect(40, 46, 6, 4, white);
    c.rect(44, 41, 2, 5, black);
    c.rect(44, 45, 2, 1, red);
    c.rect(45, 40, 4, 2, black);
    c.rect(41, 50, 1, 5, black);
    c.rect(44, 50, 1, 5, black);
    // A capybara on the bank.
    let brown = c.k(0x8b5a3c);
    c.rect(18, 58, 9, 4, brown);
    c.rect(25, 57, 4, 3, brown);
    c.rect(19, 62, 1, 2, brown);
    c.rect(25, 62, 1, 2, brown);
}

fn amazon(c: &mut Canvas) {
    c.sky(30);
    c.cloud(20, 6, 22);
    let mut rng = Rng(9);
    let canopy = [c.k(0x1f5f2f), c.k(0x2c7a3a), c.k(0x3d8f44)];
    c.ridge(34, H as i32, canopy[0], |x| {
        2.0 + (x / 5.0).sin().abs() * 3.0
    });
    for row in 0..3 {
        for _ in 0..34 {
            let x = rng.below(W as u32 + 10) as i32 - 5;
            let y = 28 + row * 5 + rng.below(4) as i32;
            c.disc(x, y, 4 + rng.below(3) as i32, canopy[row as usize]);
        }
    }
    let river = c.k(0x8a6a3e);
    let river_light = c.k(0xb08b55);
    for y in 42..H as i32 {
        let t = (y - 42) as f32 / 30.0;
        let center = 64.0 + (y as f32 / 7.0).sin() * 10.0;
        let half = 6.0 + t * 30.0;
        for x in (center - half) as i32..(center + half) as i32 {
            c.px(
                x,
                y,
                if (x + y * 3) % 11 == 0 {
                    river_light
                } else {
                    river
                },
            );
        }
    }
    for _ in 0..30 {
        let side = if rng.below(2) == 0 { 6 } else { 108 };
        let x = side + rng.below(16) as i32;
        let y = 46 + rng.below(24) as i32;
        c.disc(x, y, 3 + rng.below(3) as i32, canopy[rng.below(3) as usize]);
    }
    // A boat.
    let hull = c.k(0x6b3a22);
    c.rect(56, 58, 14, 2, hull);
    c.rect(58, 60, 10, 1, hull);
    c.rect(60, 55, 6, 3, c.k(0xe6dccb));
}

fn dunes(c: &mut Canvas) {
    c.sky(34);
    c.cloud(40, 8, 18);
    let light = c.k(0xfbf4e2);
    let shade = c.k(0xe3d6b8);
    c.ridge(44, H as i32, shade, |x| 8.0 + (x / 11.0).sin() * 5.0);
    c.ridge(52, H as i32, light, |x| 6.0 + (x / 9.0 + 1.5).sin() * 5.0);
    c.ridge(64, H as i32, shade, |x| 4.0 + (x / 13.0 + 3.0).sin() * 3.0);
    c.ridge(70, H as i32, light, |x| 3.0 + (x / 8.0).sin() * 2.0);
    let lagoon = c.k(0x39b3c7);
    let lagoon_light = c.k(0x8fe0e6);
    for (cx, cy, rx, ry) in [(30, 56, 14, 3), (92, 60, 18, 4), (66, 50, 8, 2)] {
        for y in -ry..=ry {
            let half = (rx as f32 * (1.0 - (y * y) as f32 / (ry * ry) as f32).sqrt()) as i32;
            c.rect(
                cx - half,
                cy + y,
                half * 2,
                1,
                if y == -ry + 1 { lagoon_light } else { lagoon },
            );
        }
    }
}

fn falls(c: &mut Canvas) {
    c.sky(24);
    let cliff = c.k(0x6a5a46);
    let cliff_dark = c.k(0x4e4234);
    let green = c.k(0x2f7a3a);
    c.rect(0, 22, W as i32, 30, cliff);
    for x in (0..W as i32).step_by(9) {
        c.rect(x, 26, 3, 24, cliff_dark);
    }
    c.ridge(24, 28, green, |x| 2.0 + (x / 3.0).sin().abs() * 3.0);
    let white = c.k(0xf4f8fb);
    let foam = c.k(0xcde8ee);
    let mut rng = Rng(3);
    for start in [8, 30, 52, 78, 100] {
        let w = 8 + rng.below(6) as i32;
        for x in start..start + w {
            for y in 26..54 {
                c.px(x, y, if (x * 7 + y) % 5 == 0 { foam } else { white });
            }
        }
    }
    c.water(52, H as i32, 31);
    let mist = c.k(0xe8f2f4);
    for _ in 0..140 {
        let x = rng.below(W as u32) as i32;
        let y = 48 + rng.below(10) as i32;
        c.px(x, y, mist);
    }
    // A rainbow over the mist.
    for (i, color) in [0xd9534f, 0xf2c14e, 0x5cb85c, 0x5b8fd9]
        .into_iter()
        .enumerate()
    {
        let color = c.k(color);
        for x in 40..90 {
            let t = (x - 65) as f32 / 25.0;
            let y = 44 - ((1.0 - t * t).max(0.0).sqrt() * 14.0) as i32 + i as i32;
            if (x + i as i32) % 2 == 0 {
                c.px(x, y, color);
            }
        }
    }
}

fn plateau(c: &mut Canvas) {
    c.sky(46);
    c.cloud(8, 12, 16);
    c.cloud(70, 6, 20);
    let rock = c.k(0xb5653a);
    let rock_dark = c.k(0x8d4a2a);
    let top = c.k(0x5f7f3a);
    // A mesa: flat top, steep walls.
    c.ridge(50, 58, rock, |x| {
        let d = (x - 70.0).abs();
        if d < 34.0 {
            24.0
        } else {
            (24.0 - (d - 34.0) * 2.5).max(0.0)
        }
    });
    c.ridge(50, 58, rock_dark, |x| {
        let d = (x - 70.0).abs();
        if d < 30.0 && (x as i32) % 7 < 2 {
            21.0
        } else {
            0.0
        }
    });
    c.rect(36, 25, 68, 2, top);
    c.ridge(52, 56, c.k(0x8a6a4a), |x| 4.0 + (x / 15.0).sin() * 3.0);
    let ground = c.k(0xb39a52);
    c.rect(0, 56, W as i32, 16, ground);
    for (x, b, r) in [
        (12, 66, 5),
        (30, 69, 4),
        (96, 67, 5),
        (116, 70, 4),
        (58, 70, 3),
    ] {
        c.round_tree(x, b, r, 0x6f8a3a);
    }
}

fn colonial(c: &mut Canvas) {
    c.sky(40);
    c.cloud(54, 6, 16);
    let hill = c.k(0x5f8a4a);
    c.ridge(44, H as i32, hill, |x| 10.0 + (x / 20.0).sin() * 6.0);
    // The church on the hill, with two towers.
    let (wall, trim) = (c.k(0xf3efe4), c.k(0x2f6fa8));
    c.rect(52, 22, 24, 16, wall);
    for tx in [50, 72] {
        c.rect(tx, 14, 6, 24, wall);
        c.rect(tx + 1, 12, 4, 2, c.k(0x6b7f8a));
        c.rect(tx + 2, 17, 2, 3, trim);
    }
    c.rect(62, 30, 4, 8, c.k(0x6b4224));
    c.rect(58, 25, 12, 1, trim);
    let street = c.k(0x9a8e7a);
    c.rect(0, 66, W as i32, 6, street);
    for (x, w, h, wall, trim) in [
        (2, 16, 12, 0xf2e3b3, 0x2f6fa8),
        (20, 14, 10, 0xf3efe4, 0x3f8f4a),
        (36, 12, 13, 0xd9a85a, 0xf3efe4),
        (82, 14, 11, 0xf3efe4, 0xa8432c),
        (98, 16, 13, 0x9fc3d9, 0xf3efe4),
        (116, 12, 10, 0xf2e3b3, 0x2f6fa8),
    ] {
        c.house(x, 66, w, h, wall, trim);
    }
}

fn two_brothers(c: &mut Canvas) {
    c.sky(42);
    c.cloud(6, 6, 18);
    c.water(42, H as i32, 17);
    let rock = c.k(0x4f6b45);
    let rock_light = c.k(0x6f8f55);
    // Morro Dois Irmãos: two steep green cones out of the sea.
    c.ridge(48, 54, rock, |x| {
        let a = (24.0 - (x - 58.0).abs() * 1.6).max(0.0);
        let b = (21.0 - (x - 78.0).abs() * 1.6).max(0.0);
        a.max(b)
    });
    c.ridge(48, 54, rock_light, |x| {
        (18.0 - (x - 55.0).abs() * 1.9).max(0.0)
    });
    let sand = c.k(0xecd49a);
    c.ridge(66, H as i32, sand, |x| 2.0 + (x / 12.0).sin() * 2.0);
    let foam = c.k(0xf4f8fb);
    c.ridge(65, 66, foam, |x| 2.0 + (x / 12.0).sin() * 2.0);
    c.palm(112, 68, 22, -0.8);
    // A dolphin jumping.
    let dolphin = c.k(0x51667a);
    for (x, y) in [
        (24, 50),
        (25, 49),
        (26, 48),
        (27, 48),
        (28, 48),
        (29, 49),
        (30, 50),
        (27, 47),
    ] {
        c.rect(x, y, 2, 1, dolphin);
    }
}

/// Draws one scene on a canvas.
type Scene = fn(&mut Canvas);

const SCENES: [(&str, Scene); 10] = [
    ("praia", beach),
    ("pao-de-acucar", sugarloaf),
    ("trilha", trail),
    ("pantanal", pantanal),
    ("amazonia", amazon),
    ("lencois", dunes),
    ("cataratas", falls),
    ("chapada", plateau),
    ("cidade-historica", colonial),
    ("noronha", two_brothers),
];

/// A PNG of RGB pixels, with stored (uncompressed) deflate blocks: no compression crate needed.
fn png(pixels: &[Rgb]) -> Vec<u8> {
    let mut raw = Vec::with_capacity(H * (W * 3 + 1));
    for row in pixels.chunks(W) {
        raw.push(0);
        raw.extend(row.iter().flatten());
    }
    let mut zlib = vec![0x78, 0x01];
    let blocks: Vec<&[u8]> = raw.chunks(65_535).collect();
    for (i, block) in blocks.iter().enumerate() {
        zlib.push(u8::from(i == blocks.len() - 1));
        let len = block.len() as u16;
        zlib.extend(len.to_le_bytes());
        zlib.extend((!len).to_le_bytes());
        zlib.extend(*block);
    }
    let (mut a, mut b) = (1u32, 0u32);
    for byte in &raw {
        a = (a + *byte as u32) % 65_521;
        b = (b + a) % 65_521;
    }
    zlib.extend(((b << 16) | a).to_be_bytes());

    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
    let mut ihdr = Vec::new();
    ihdr.extend((W as u32).to_be_bytes());
    ihdr.extend((H as u32).to_be_bytes());
    ihdr.extend([8, 2, 0, 0, 0]);
    for (kind, data) in [(b"IHDR", ihdr), (b"IDAT", zlib), (b"IEND", Vec::new())] {
        out.extend((data.len() as u32).to_be_bytes());
        let mut chunk = kind.to_vec();
        chunk.extend(&data);
        out.extend(&chunk);
        out.extend(crc32(&chunk).to_be_bytes());
    }
    out
}

fn crc32(bytes: &[u8]) -> u32 {
    let mut crc = !0u32;
    for byte in bytes {
        crc ^= *byte as u32;
        for _ in 0..8 {
            crc = if crc & 1 == 1 {
                (crc >> 1) ^ 0xedb8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

fn main() -> Result<()> {
    for dir in OUT_DIRS {
        std::fs::create_dir_all(dir).with_context(|| format!("creating {dir}"))?;
    }
    let mut number = 0;
    for light in [&DAY, &SUNSET] {
        for (name, draw) in SCENES {
            number += 1;
            let mut canvas = Canvas::new(light);
            draw(&mut canvas);
            let bytes = png(&canvas.pixels);
            let file = format!("{number:02}.png");
            for dir in OUT_DIRS {
                let path = Path::new(dir).join(&file);
                std::fs::write(&path, &bytes)
                    .with_context(|| format!("writing {}", path.display()))?;
            }
            println!(
                "{file} {name}{}",
                if light.tint.is_some() {
                    " (pôr do sol)"
                } else {
                    ""
                }
            );
        }
    }
    Ok(())
}
