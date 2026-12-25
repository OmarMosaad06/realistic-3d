# realistic-3d

[![Release](https://img.shields.io/github/v/release/OmarMosaad06/realistic-3d?label=release)](https://github.com/OmarMosaad06/realistic-3d/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/OmarMosaad06/realistic-3d/total?label=downloads)](https://github.com/OmarMosaad06/realistic-3d/releases)
[![Licence](https://img.shields.io/badge/licence-free%20to%20use%2C%20not%20to%20sell-blue)](LICENSE)

**More realistic 3D models that you can turn around in a web page. Claude builds, photographs and fixes them before handing them over.**

<p dir="rtl"><b>موديلات 3D أقرب للحقيقة، تلفّها بإيدك جوه صفحة ويب. Claude بيبني، يصوّر، ويصلّح قبل ما يسلّمك.</b></p>

[**Download ZIP**](https://github.com/OmarMosaad06/realistic-3d/releases/latest/download/realistic-3d.zip) · [English](#english) · [بالعربي](#بالعربي)

![Before and after](images/before-after.jpg)

## English

**The picture:** Same request and same AI model, without and with the skill. One example; results vary.

### Install

**Claude app**

1. Download [realistic-3d.zip](https://github.com/OmarMosaad06/realistic-3d/releases/latest/download/realistic-3d.zip). **Don't unzip it.** If Safari unzips it by itself, use Chrome.
2. Open Settings > Capabilities and turn on "Code execution and file creation".
3. In the sidebar: Plugins, then Add, then "Upload plugin", and upload the ZIP.

If you see Customize instead of Plugins: Customize > Skills, click +, then "Create skill", then "Upload a skill".

**Claude Code** (one line after the other)

```text
/plugin marketplace add OmarMosaad06/realistic-3d
/plugin install realistic-3d@omar-realistic-3d
```

**With the [Skills CLI](https://github.com/vercel-labs/skills)** (needs Node.js)

```bash
npx skills add OmarMosaad06/realistic-3d
```

### Try it

Start a new chat and ask, for example:

- Make a 3D model of an old radio that I can turn around.
- Turn the product in this photo into a 3D model.
- Make a cartoon tree for a game and export it as GLB.

### How it works

```mermaid
flowchart LR
  A["Study the shape and sizes"] --> B["Build the model"] --> C["Check the parts"] --> D["Photograph it from several sides"]
  D -->|"faults found"| B
  D -->|"looks right"| E["Hand over the page"]
```

### What's inside

| Part | What it does |
| --- | --- |
| **Building kit** | Shapes, materials, light and motion |
| **Automatic check** | Finds floating parts and flickering surfaces |
| **Review pictures** | Photographs the model so Claude can see the faults |
| **Cartoon and game styles** | Light models as GLB files |

```text
skills/
└── realistic-3d/
    ├── SKILL.md      the main instructions
    ├── assets/       ready-made 3D kit and page template
    ├── references/   guides that Claude opens when needed
    └── scripts/      check, photograph, bake light, export
```

### Requirements

- A Claude account. Skills can be uploaded on every plan, including Free. On work accounts, an admin may have turned this off.
- With Claude Code on your computer: Python 3 and Node.js. Claude installs the rest.
- Internet, because the finished page loads three.js from the web.

### Limits

- Not every result looks good the first time. Tell Claude what you don't like and it can change it.
- Faces, hands and animals look like figurines.
- Not for 3D printing or engineering drawings (CAD).
- It takes longer and uses more of your usage than a normal chat.

### Updating

Claude app: download the newest ZIP and upload it again. Claude Code:

```bash
claude plugin marketplace update omar-realistic-3d
claude plugin update realistic-3d@omar-realistic-3d
```

### Licence and credits

Use it, change it and share it for free, even in paid work. Don't sell the skill itself, and keep my name and the licence file with it. Details: [LICENSE](LICENSE) (MIT with the Commons Clause).

Made by Omar Mosaad. The public projects that gave ideas are listed at the end of [SKILL.md](skills/realistic-3d/SKILL.md).

Working in Blender? Try [realistic-blender](https://github.com/OmarMosaad06/realistic-blender).

This is a personal project, not affiliated with Anthropic.

---

<div dir="rtl">

## بالعربي

**الصورة:** نفس الطلب ونفس موديل الـ AI، من غير الـ skill وبيها. مثال واحد، والنتيجة بتختلف من مرة للتانية.

### التركيب

**تطبيق Claude**

1. نزّل <a href="https://github.com/OmarMosaad06/realistic-3d/releases/latest/download/realistic-3d.zip">realistic-3d.zip</a>. **ماتفكّش الضغط.** لو Safari فكّه لوحده، نزّله من Chrome.
2. افتح Settings ثم Capabilities، وشغّل Code execution and file creation.
3. من القايمة اللي على الجنب: Plugins، بعدها Add، بعدها Upload plugin، وارفع الـ ZIP.

لو عندك Customize بدل Plugins: ‏Customize ثم Skills، دوس +، بعدها Create skill، بعدها Upload a skill.

**Claude Code** (سطر ورا التاني):

</div>

```text
/plugin marketplace add OmarMosaad06/realistic-3d
/plugin install realistic-3d@omar-realistic-3d
```

<div dir="rtl">

### جرّبها

افتح شات جديد واكتب مثلًا:

- اعملي موديل 3D لراديو قديم أقدر ألفّه.
- حوّل المنتج اللي في الصورة دي لموديل 3D.
- اعملي شجرة ستايل كرتون للعبة، وطلّعها GLB.

### بتشتغل إزاي

</div>

```mermaid
flowchart LR
  A["يفهم الشكل والمقاسات"] --> B["يبني الموديل"] --> C["يفحص الأجزاء"] --> D["يصوّره من كذا ناحية"]
  D -->|"فيه غلطات"| B
  D -->|"تمام"| E["يسلّمك الصفحة"]
```

<div dir="rtl">

### فيها إيه

| الحاجة | بتعمل إيه |
| --- | --- |
| **أدوات بناء** | أشكال، خامات، إضاءة وحركة |
| **فحص تلقائي** | بيلاقي الأجزاء الطايرة والأسطح اللي بترعش |
| **صور للمراجعة** | بيصوّر الموديل عشان Claude يشوف الغلطات |
| **ستايل كرتون وألعاب** | موديلات خفيفة بصيغة GLB |

### محتاجة إيه

- حساب Claude. رفع الـ skills متاح على كل الخطط، والمجانية كمان. على حسابات الشغل ممكن الأدمن يكون قافلها.
- مع Claude Code على جهازك: ‏Python 3 وNode.js. ‏Claude بينزّل الباقي.
- إنترنت، لأن الصفحة بتحمّل three.js من النت.

### حدودها

- مش كل نتيجة هتطلع حلوة من أول مرة. قول لـ Claude إيه اللي مش عاجبك وهو يعدّل.
- الوشوش والإيدين والحيوانات بتطلع شبه التماثيل.
- مش للطباعة 3D ولا للرسومات الهندسية (CAD).
- بتاخد وقت وبتستهلك من الـ usage أكتر من شات عادي.

### الرخصة

استخدمها وعدّل فيها وشاركها ببلاش، حتى في شغل بفلوس. بس ماتبيعش الـ skill نفسها، وسيب اسمي وملف الرخصة معاها. التفاصيل في [LICENSE](LICENSE).

بتشتغل على Blender؟ جرّب [realistic-blender](https://github.com/OmarMosaad06/realistic-blender).

مشروع شخصي من عمر مسعد، مش تابع لـ Anthropic.

</div>
