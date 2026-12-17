# Troca o ícone e a tela de abertura padrão do Capacitor pelos do Minhas Contas.
# Roda no GitHub Actions depois de "npx cap add android".
import pathlib, shutil
from PIL import Image

res = pathlib.Path("android/app/src/main/res")
icone = Image.open("build/icon.png").convert("RGBA")

# sem o ícone adaptativo (xml), o Android usa os PNGs abaixo
shutil.rmtree(res / "mipmap-anydpi-v26", ignore_errors=True)
for pasta, lado in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    img = icone.resize((lado, lado), Image.LANCZOS)
    for nome in ("ic_launcher.png", "ic_launcher_round.png"):
        img.save(res / f"mipmap-{pasta}" / nome)

# tela de abertura: fundo azul do menu com o ícone no centro
for splash in res.glob("drawable*/splash.png"):
    w, h = Image.open(splash).size
    lado = min(w, h) // 3
    tela = Image.new("RGBA", (w, h), "#0d4159")
    tela.alpha_composite(icone.resize((lado, lado), Image.LANCZOS), ((w - lado) // 2, (h - lado) // 2))
    tela.convert("RGB").save(splash)

print("ícones trocados")
