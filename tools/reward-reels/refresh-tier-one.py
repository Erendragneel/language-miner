"""Stage a silent Tier 1 reel and poster from existing game art.

Run with Pillow and PyAV installed, FFMPEG pointing to the local encoder, and
Sharp available to Node (or SHARP_MODULE pointing to the module). The caller
provides an output folder and verifies the preview before installing media.
"""

import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess

import av
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps


ROOT = Path(__file__).resolve().parents[2]
MEDIA = ROOT / "patreon-reels/v285"
ACCENT = "#70f2c8"
PANEL_SIZE = (330, 440)
ENCODE_FILTER = (
    "zoompan=z='min(zoom+0.0002,1.025)':x='iw/2-iw/zoom/2':"
    "y='ih/2-ih/zoom/2':d=144:s=960x540:fps=24,"
    "fade=t=in:d=0.25,fade=t=out:st=5.75:d=0.25,format=yuv420p"
)


def ffmpeg(*args):
    subprocess.run(
        [os.environ.get("FFMPEG", "ffmpeg"), "-hide_banner", "-loglevel", "error", "-y",
         *map(str, args)],
        check=True,
    )


def portrait_panel():
    panel = Image.new("RGBA", PANEL_SIZE, "#080f1c")
    glow = Image.new("RGBA", PANEL_SIZE)
    ImageDraw.Draw(glow).ellipse((23, 49, 306, 413), fill=(29, 82, 97, 184))
    panel.alpha_composite(glow.filter(ImageFilter.GaussianBlur(58)))
    return panel


def miner_art():
    panel = portrait_panel()
    portrait = Image.open(ROOT / "anime-miner-v1.png").convert("RGBA")
    left, top, right, _ = portrait.getchannel("A").getbbox()
    portrait = ImageOps.contain(portrait.crop((left - 12, top - 14, right + 12, 960)), (312, 424))
    alpha = portrait.getchannel("A")
    fade = Image.new("L", portrait.size, 255)
    draw = ImageDraw.Draw(fade)
    for y in range(portrait.height - 48, portrait.height):
        draw.line((0, y, portrait.width, y), fill=round(255 * (portrait.height - 1 - y) / 47))
    portrait.putalpha(ImageChops.multiply(alpha, fade))
    panel.alpha_composite(portrait, ((panel.width - portrait.width) // 2, 18))
    return panel


def pickaxe_image(finish):
    renderer = """
      const fs = require('node:fs');
      const vm = require('node:vm');
      const sharp = require(process.env.SHARP_MODULE || 'sharp');
      const context = {window: {}};
      vm.runInNewContext(fs.readFileSync('pickaxe-finishes.js', 'utf8'), context);
      const preview = context.window.LanguageMinerPickaxeFinishes.preview(process.argv[1]);
      const svg = preview.match(/<svg[\\s\\S]*?<\\/svg>/)[0]
        .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="820" height="465" ');
      sharp(Buffer.from(svg)).png().toBuffer().then(buffer => process.stdout.write(buffer))
        .catch(error => { console.error(error); process.exitCode = 1; });
    """
    buffer = subprocess.check_output(["node", "-e", renderer, finish], cwd=ROOT)
    image = Image.open(io.BytesIO(buffer)).convert("RGBA")
    return image.crop(image.getchannel("A").getbbox())


def pickaxe_art():
    panel = portrait_panel()
    for finish, width, angle, x, y in (
        ("frost", 242, -29, 23, 68),
        ("gold", 278, -29, 29, 117),
    ):
        item = pickaxe_image(finish)
        item = ImageOps.contain(item, (width, 245))
        item = item.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
        shadow = Image.new("RGBA", item.size, "#020611")
        shadow.putalpha(item.getchannel("A").filter(ImageFilter.GaussianBlur(6)))
        panel.alpha_composite(shadow, (x, y + 11))
        panel.alpha_composite(item, (x, y))
    return panel


def frame(art, scene):
    background = ImageOps.fit(Image.open(ROOT / "adventure-world.png").convert("RGB"), (960, 540))
    background = background.filter(ImageFilter.GaussianBlur(7)).convert("RGBA")
    background.alpha_composite(Image.new("RGBA", background.size, (4, 12, 27, 200)))
    draw = ImageDraw.Draw(background)
    draw.rounded_rectangle((30, 22, 930, 496), radius=28, fill="#14243a", outline=ACCENT, width=3)
    left, top = (background.width - art.width) // 2, 39
    background.alpha_composite(art, (left, top))
    draw.rectangle((left, top, left + art.width - 1, top + art.height - 1), outline="#47617a")
    for marker in range(4):
        x = 392 + marker * 46
        draw.rounded_rectangle((x, 514, x + 30, 519), radius=2, fill=ACCENT if marker == scene else "#40536b")
    return background.convert("RGB")


def video_identity(path):
    with av.open(str(path)) as movie:
        video = movie.streams.video[0]
        info = (len(movie.streams.video), len(movie.streams.audio), video.codec_context.name,
                video.width, video.height, float(video.duration * video.time_base))
        frames = [hashlib.sha256(frame.to_ndarray(format="yuv420p").tobytes()).hexdigest()
                  for frame in movie.decode(video=0)]
    with av.open(str(path)) as movie:
        packets = [hashlib.sha256(bytes(packet)).hexdigest()
                   for packet in movie.demux(video=0) if packet.size]
    return info, frames, packets


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)

    source = MEDIA / "en/tier-1.mp4"
    segments = []
    for index, art in enumerate((miner_art(), pickaxe_art())):
        still = output / f"scene-{index + 1}.png"
        shot = frame(art, index)
        shot.save(still)
        if index == 0:
            shot.save(output / "tier-1.jpg", quality=92, subsampling=0)
        clip = output / f"scene-{index + 1}.mp4"
        ffmpeg("-loop", "1", "-i", still, "-vf", ENCODE_FILTER, "-t", "6", "-an",
               "-c:v", "libx264", "-preset", "fast", "-crf", "23", clip)
        segments.append(clip)

    tail = output / "retained-tail.mp4"
    ffmpeg("-ss", "12", "-i", source, "-t", "12", "-map", "0:v:0", "-an", "-c", "copy", tail)
    segments.append(tail)
    listing = output / "concat.txt"
    listing.write_text("".join(f"file '{part.name}'\n" for part in segments), encoding="utf-8")
    result = output / "tier-1.mp4"
    ffmpeg("-f", "concat", "-safe", "0", "-i", listing, "-an", "-c", "copy", "-movflags", "+faststart", result)

    before, old_frames, old_packets = video_identity(source)
    after, new_frames, new_packets = video_identity(result)
    assert before == after == (1, 0, "h264", 960, 540, 24.0)
    assert len(old_frames) == len(new_frames) == len(old_packets) == len(new_packets) == 576
    assert new_frames[288:] == old_frames[288:], "Wallpaper scenes must decode identically"
    assert new_packets[288:] == old_packets[288:], "Wallpaper scene packets must remain identical"
    print(json.dumps({"duration": after[-1], "audioStreams": after[1], "frames": len(new_frames),
                      "preservedTailFrames": 288, "preservedTailPackets": 288}))


if __name__ == "__main__":
    main()
