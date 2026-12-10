# Auto-sync report

Branch `auto-sync`. Built from the brief: the title parser (`src/sync/title.ts`), the resolver (`src/sync/resolve.ts`), the sync logic (`src/sync/sync.ts`), the two thin scripts `npm run add-lecture` and `npm run sync-playlist` (run with `tsx`, added as a devDependency), the smoke test turned into invariants, and the README section «التحديث الأسبوعي».

## Resolver on the 184 existing lectures

Each lecture's playlist title was rebuilt from its page and resolved against the map as it stood before that lecture (every non-lecture page, and only the lectures with a lower course number).

| result | lectures |
|---|---|
| exact parent | 99 |
| an ancestor of the parent (its topic, or a subtopic above it) | 45 |
| refused (`no-match`) | 38 |
| placed outside its branch | 2 (L018, L129) |

With only the two rules in the brief, 120 of the 184 failed. Two general rules, described under Deviations, brought that down to the 40 above. None of the 40 can be fixed without guessing, so they are listed as known limitations, and `tests/resolve.test.ts` pins both lists. If a rule change moves any lecture into or out of them, the test fails.

**Refused.** These are almost all the first lecture of a new topic or subtopic whose title does not name it, for example L031 «مدخل إلى فقه المخلوقية» under N2a, or open Q&A sessions such as L076 «مجلس مفتوح لإجابة الأسئلة». A refusal is the safe outcome: the weekly run stops and asks the owner.

**Placed outside its branch.** These are the two cases where the title names a place other than the one the owner chose. The weekly run would put a lecture like these in the wrong place without asking:
- L018 «كيف أعقل 01 | خارطة عامة» names Q6b كيف أعقل, but the owner put it in Q6a لماذا الحديث في العقل.
- L129 «فقه الأخلاق 01 | …» names T1 فقه الأخلاق, but the owner put it in T8a مقدمة.

Both were first lectures of a new part of the course. A misplaced lecture can be moved in the Editor with نقل تحت.

<details><summary>Every refused or misplaced lecture</summary>

| lecture | actual parent | resolved | result | title |
|---|---|---|---|---|
| L001 | M0a | — | no-match | قصة فقه النفس وخطة المجالس العامة |
| L002 | M1a | — | no-match | الحيل النفسية والمُخادَعات 01 |
| L004 | Q0a | — | no-match | تاريخ النفس عند غير المسلمين |
| L005 | Q0a | — | no-match | تاريخ النفس عند المسلمين |
| L006 | Q0a | — | no-match | من تاريخ النفس إلى فقه النفس |
| L007 | Q1 | — | no-match | المدخلات في العالم العولمي اليوم 01 |
| L009 | Q2 | — | no-match | المدخلات والحواس |
| L010 | Q3 | — | no-match | المدخلات والدماغ |
| L011 | Q4 | — | no-match | تدبر ما سبق والعمل به |
| L012 | Q4 | — | no-match | آثار الحس والمدخلات والجهل وعلاقته بالصحة النفسية |
| L014 | Q5a | — | no-match | التفكير وحده لا يكفي | فلسفة سفسطة منطق علموية |
| L015 | Q5a | — | no-match | مراجع التفكير ومصادره | إجابات لماذا أفعل ما أفعل |
| L016 | Q5a | — | no-match | التفكير وحده لا يكفي | هل عقلي يكفيني؟! |
| L017 | Q6a | — | no-match | العقل | ما هو؟ ولماذا؟ وما معوّقاته؟ |
| L018 | Q6a | Q6b | misplaced | كيف أعقل 01 | خارطة عامة |
| L024 | Q7a | — | no-match | ماذا أقرأ؟ ولماذا؟ وكيف؟ |
| L025 | Q7a | — | no-match | خلاصات + مراجع |
| L026 | Q7a | — | no-match | أسئلة تجريبية ما قبل الاختبار |
| L027 | Q7a | — | no-match | إجابات أسئلة الاختبار |
| L028 | N1a | — | no-match | ونفس 00 |
| L029 | N1a | — | no-match | موجز ما سبق + خطة ما يلي |
| L030 | N1a | — | no-match | خارطة ونفس + فقه الوجود |
| L031 | N2a | — | no-match | مدخل إلى فقه المخلوقية |
| L032 | N2a | — | no-match | فقه المخلوقية وسننها |
| L033 | N2a | — | no-match | فقه المخلوقية وسننها 02 | مدخل إلى كراسة قراءة النفس |
| L034 | N3a | — | no-match | من فقه المخلوقية إلى الحاجة وسننها 01 |
| L045 | N4a | — | no-match | من فقه الحاجات إلى المُسخّرات والنِعم 01 |
| L076 | N5e | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L080 | N6a | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L081 | N7a | — | no-match | فقه القول أو لسان النفس 01 | لماذا الإبانة والتعبير؟ ولماذا الآن؟ |
| L100 | N9a | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L117 | N9a | — | no-match | فقه الإخلاص والأول والأولى | الله ثم النفس فالآخرون | التزكية |
| L118 | N11a | — | no-match | مراجعة + ثمرات صلاة الجماعة |
| L119 | N11a | — | no-match | مدارسة إجابات الجمهور حول ثمرات صلاة الجماعة 01 |
| L121 | N11b | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L124 | N12a | — | no-match | خلاصات المجالس السابقة + تكليف قبل مجالس لتعارفوا |
| L125 | N12b | — | no-match | مجلس مفتوح لعرض إجابات الجمهور لتكليف خلاصات المجالس السابقة 01 |
| L127 | N12b | — | no-match | مجلس مفتوح لعرض إجابات جمهور تكليف خلاصات المجالس السابقة 03 والأخير |
| L128 | T8a | — | no-match | مقدّمة + خطة المجالس + مدخل إلى فقه الأخلاق |
| L129 | T8a | T1 | misplaced | فقه الأخلاق 01 | أهميتها + أولياتها في مجالس سابقة + تعريفها |

</details>

<details><summary>All 184</summary>

| lecture | actual parent | resolved | result | title |
|---|---|---|---|---|
| L001 | M0a | — | no-match | قصة فقه النفس وخطة المجالس العامة |
| L002 | M1a | — | no-match | الحيل النفسية والمُخادَعات 01 |
| L003 | M1a | M1 | ancestor | الحيل النفسية والمُخادَعات 02 | الأعراض والعلاج |
| L004 | Q0a | — | no-match | تاريخ النفس عند غير المسلمين |
| L005 | Q0a | — | no-match | تاريخ النفس عند المسلمين |
| L006 | Q0a | — | no-match | من تاريخ النفس إلى فقه النفس |
| L007 | Q1 | — | no-match | المدخلات في العالم العولمي اليوم 01 |
| L008 | Q1 | Q1 | exact | المدخلات في العالم العولمي اليوم 02 |
| L009 | Q2 | — | no-match | المدخلات والحواس |
| L010 | Q3 | — | no-match | المدخلات والدماغ |
| L011 | Q4 | — | no-match | تدبر ما سبق والعمل به |
| L012 | Q4 | — | no-match | آثار الحس والمدخلات والجهل وعلاقته بالصحة النفسية |
| L013 | Q5a | Q5a | exact | التفكير | ماذا؟ لماذا؟ كيف؟ |
| L014 | Q5a | — | no-match | التفكير وحده لا يكفي | فلسفة سفسطة منطق علموية |
| L015 | Q5a | — | no-match | مراجع التفكير ومصادره | إجابات لماذا أفعل ما أفعل |
| L016 | Q5a | — | no-match | التفكير وحده لا يكفي | هل عقلي يكفيني؟! |
| L017 | Q6a | — | no-match | العقل | ما هو؟ ولماذا؟ وما معوّقاته؟ |
| L018 | Q6a | Q6b | misplaced | كيف أعقل 01 | خارطة عامة |
| L019 | Q6b | Q6b | exact | كيف أعقل 02 | الفِطرة |
| L020 | Q6b | Q6b | exact | كيف أعقل 03 | الكسب | اللسان واللغة والحقيقة والمجاز |
| L021 | Q6b | Q6b | exact | كيف أعقل 04 | من الحقيقة إلى الحق |
| L022 | Q6b | Q6b | exact | كيف أعقل 05 | من الوحي إلى الإسلام |
| L023 | Q6b | Q6b | exact | كيف أعقل 06 | من العلم إلى العمل | لماذا (اقرأ) |
| L024 | Q7a | — | no-match | ماذا أقرأ؟ ولماذا؟ وكيف؟ |
| L025 | Q7a | — | no-match | خلاصات + مراجع |
| L026 | Q7a | — | no-match | أسئلة تجريبية ما قبل الاختبار |
| L027 | Q7a | — | no-match | إجابات أسئلة الاختبار |
| L028 | N1a | — | no-match | ونفس 00 |
| L029 | N1a | — | no-match | موجز ما سبق + خطة ما يلي |
| L030 | N1a | — | no-match | خارطة ونفس + فقه الوجود |
| L031 | N2a | — | no-match | مدخل إلى فقه المخلوقية |
| L032 | N2a | — | no-match | فقه المخلوقية وسننها |
| L033 | N2a | — | no-match | فقه المخلوقية وسننها 02 | مدخل إلى كراسة قراءة النفس |
| L034 | N3a | — | no-match | من فقه المخلوقية إلى الحاجة وسننها 01 |
| L035 | N3a | N3a | exact | من فقه المخلوقية إلى الحاجة وسننها 02 |
| L036 | N3a | N3a | exact | من فقه المخلوقية إلى الحاجة وسننها 03 |
| L037 | N3a | N3a | exact | من فقه المخلوقية إلى الحاجة وسننها 04 |
| L038 | N3a | N3a | exact | من فقه المخلوقية إلى الحاجة وسننها 05 |
| L039 | N3a | N3a | exact | من فقه المخلوقية إلى الحاجة وسننها 06 |
| L040 | N3a | N3 | ancestor | من فقه المخلوقية إلى الحاجة وسننها 07 | الحاجات النفسية |
| L041 | N3a | N3 | ancestor | من فقه المخلوقية إلى الحاجة وسننها 08 | ثمرات التبصر بالحاجات |
| L042 | N3b | N3 | ancestor | من فقه المخلوقية إلى الحاجة وسننها 09 | صور من واقع الحياة اليومية |
| L043 | N3b | N3 | ancestor | من فقه المخلوقية إلى الحاجة وسننها 10 | مجلس مفتوح لإجابة الأسئلة 01 |
| L044 | N3b | N3b | exact | من فقه المخلوقية إلى الحاجة وسننها 11 | مجلس مفتوح لإجابة الأسئلة 02 |
| L045 | N4a | — | no-match | من فقه الحاجات إلى المُسخّرات والنِعم 01 |
| L046 | N4a | N4a | exact | المُسخّرات والنِعم 02 |
| L047 | N4a | N4a | exact | المُسخّرات والنِعم 03 |
| L048 | N4a | N4a | exact | المُسَخّرات والنِعم 04 |
| L049 | N4a | N4a | exact | المُسخّرات والنِعم 05 | طوفان الأقصى + إجابات أسئلة |
| L050 | N4a | N4a | exact | المُسخّرات والنِعم 06 |
| L051 | N5a | N5 | ancestor | فقه الألم 01 | ما قبل تعريف الألم |
| L052 | N5a | N5 | ancestor | فقه الألم 02 | محاولات تعريف الألم | ماذا؟ ولماذا؟ وكيف؟ |
| L053 | N5a | N5 | ancestor | فقه الألم 03 | إجابات أسئلة + التعرف على خير الألم من تعريفه وسننه |
| L054 | N5a | N5 | ancestor | فقه الألم 04 | ثمرات الألم ونِعمه وهِباتُه 01 |
| L055 | N5a | N5a | exact | فقه الألم 05 | ثمرات الألم ونِعمه وهِباته 02 |
| L056 | N5a | N5 | ancestor | فقه الألم 06 | مجلس مفتوح لإجابات الأسئلة |
| L057 | N5b | N5b | exact | فقه الألم 07 | سؤال الشر ومشكلته ومعضلته 01 |
| L058 | N5b | N5b | exact | فقه الألم 08 | سؤال الشر ومشكلته ومعضلته 02 | محاولات فقه الشر |
| L059 | N5b | N5b | exact | فقه الألم 09 | سؤال الشر ومشكلته ومعضلته 03 | معضلة تعريف الشر |
| L060 | N5b | N5b | exact | فقه الألم 10 | سؤال الشر ومشكلته ومعضلته 04 | معنى الشر في فقه النفس |
| L061 | N5b | N5b | exact | فقه الألم 11 | سؤال الشر ومشكلته ومعضلته 05 | الشر خلق من خلق الله |
| L062 | N5b | N5b | exact | فقه الألم 12 | سؤال الشر ومشكلته ومعضلته 06 | لماذا خلق الله الشر؟ |
| L063 | N5b | N5b | exact | فقه الألم 13 | سؤال الشر ومشكلته ومعضلته 07 | مجلس لإجابة الأسئلة |
| L064 | N5c | N5c | exact | فقه الألم 14 | ما بعد فقه الألم 01 | مباحث متعلقة بالألم |
| L065 | N5c | N5c | exact | فقه الألم 15 | ما بعد فقه الألم 02 | الألم والشقاء والطمأنينة 01 |
| L066 | N5c | N5c | exact | فقه الألم 16 | ما بعد فقه الألم 03 | الألم والشقاء والطمأنينة 02 |
| L067 | N5d | N5d | exact | فقه الألم 17 | الإيمان والصحة النفسية 01 | المؤمن لا يمرض نفسيا! |
| L068 | N5d | N5d | exact | فقه الألم 18 | الإيمان والصحة النفسية 02 | المؤمن لا يمرض نفسيا! |
| L069 | N5d | N5d | exact | فقه الألم 19 | الإيمان والصحة النفسية 03 | المؤمن لا يمرض نفسيا! |
| L070 | N5d | N5d | exact | فقه الألم 20 | الإيمان والصحة النفسية 03/02/01 أسئلة وردود ومراجعات |
| L071 | N5e | N5e | exact | فقه الألم 21 | تدريبات الألم والصبر 01 | مع الله |
| L072 | N5e | N5e | exact | فقه الألم 22 | تدريبات الألم والصبر 02 |
| L073 | N5e | N5e | exact | فقه الألم 23 | تدريبات الألم والصبر 03 |
| L074 | N5e | N5e | exact | فقه الألم 24 | تدريبات الألم والصبر 04 |
| L075 | N5e | N5e | exact | فقه الألم 25 | تدريبات الألم والصبر 05 |
| L076 | N5e | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L077 | N6a | N6a | exact | فقه الزهد والتخلية 01 |
| L078 | N6a | N6a | exact | فقه الزهد والتخلية 02 |
| L079 | N6a | N6a | exact | فقه الزهد والتخلية 03 |
| L080 | N6a | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L081 | N7a | — | no-match | فقه القول أو لسان النفس 01 | لماذا الإبانة والتعبير؟ ولماذا الآن؟ |
| L082 | N7a | N7 | ancestor | فقه القول أو لسان النفس 02 | كيف أعبر؟ وكيف أبين؟ |
| L083 | N7a | N7 | ancestor | فقه القول أو لسان النفس 03 | ما الفرق بين كيف أبين وكيف أعبر؟ |
| L084 | N7a | N7 | ancestor | فقه القول أو لسان النفس 04 | ما هو الأولى بالتعبير ثم بالبيان؟ |
| L085 | N7a | N7 | ancestor | فقه القول أو لسان النفس 05 | من هو الأولى بالتعبير ثم بالبيان؟ |
| L086 | N7a | N7 | ancestor | فقه القول أو لسان النفس 06 | فقه البيان |
| L087 | N7b | N7 | ancestor | فقه القول أو لسان النفس 07 | إجابة أسئلة الجمهور |
| L088 | N7b | N7b | exact | فقه القول أو لسان النفس 08 | إجابة أسئلة الجمهور |
| L089 | N7b | N7b | exact | فقه القول أو لسان النفس 09 | إجابة أسئلة الجمهور |
| L090 | N7c | N7 | ancestor | فقه القول أو لسان النفس 10 | إجابة أسئلة + آثار ونصوص |
| L091 | N7c | N7 | ancestor | فقه القول أو لسان النفس 11 | آيات وأحاديث وآثار |
| L092 | N7c | N7c | exact | فقه القول أو لسان النفس 12 | آيات وأحاديث وآثار |
| L093 | N7c | N7c | exact | فقه القول أو لسان النفس 13 | آيات وأحاديث وآثار |
| L094 | N7d | N7d | exact | فقه القول أو لسان النفس 14 | التحديث بنعمة الله |
| L095 | N7d | N7 | ancestor | فقه القول أو لسان النفس 15 | إجابة أسئلة الجمهور |
| L096 | N8a | N8a | exact | فقه الهجرة 01 | من الأنس إلى الخلطة فالغربة |
| L097 | N8a | N8a | exact | فقه الهجرة 02 |
| L098 | N8a | N8a | exact | فقه الهجرة 03 |
| L099 | N9a | N9a | exact | فقه الإخلاص |
| L100 | N9a | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L101 | N10b | N10b | exact | فقه عمل اليوم والليلة 01 | لماذا العمل؟ |
| L102 | N10c | N10 | ancestor | فقه عمل اليوم والليلة 02 | تسديد النية أو الهدف |
| L103 | N10c | N10 | ancestor | فقه عمل اليوم والليلة 03 | كيف أسدد سعيي؟ |
| L104 | N10c | N10 | ancestor | فقه عمل اليوم والليلة 04 | كيف أسدد سعيي وعملي؟ 02 خرافة الشغف 01 |
| L105 | N10c | N10 | ancestor | فقه عمل اليوم والليلة 05 | خرافة الشغف 02 | أمثلة عملية |
| L106 | N10c | N10 | ancestor | فقه عمل اليوم والليلة 06 | بين الحاجة والشغف والقدرات والمهارات |
| L107 | N10d | N10 | ancestor | فقه عمل اليوم والليلة 07 | مجلس مفتوح لإجابة الأسئلة 01 |
| L108 | N10d | N10d | exact | فقه عمل اليوم والليلة 08 | مجلس مفتوح لإجابة الأسئلة 02 |
| L109 | N10e | N10 | ancestor | فقه عمل اليوم والليلة 09 | الخطة اليومية + الترتيب والتنظيم |
| L110 | N10e | N10 | ancestor | فقه عمل اليوم والليلة 10 | أمثلة من عيادة الأطفال |
| L111 | N10e | N10 | ancestor | فقه عمل اليوم والليلة 11 | الأعمال الراتبة وضرورتها وفقه الملل. |
| L112 | N10f | N10 | ancestor | فقه عمل اليوم والليلة 12 | اليوم والليلة + مركزية الصلاة |
| L113 | N10f | N10 | ancestor | فقه عمل اليوم والليلة 13 | أقل القليل 01 |
| L114 | N10f | N10f | exact | فقه عمل اليوم والليلة 14 | أقل القليل 02 |
| L115 | N10f | N10 | ancestor | فقه عمل اليوم والليلة 15 | أقل القليل 03 | الترويح والتعارف |
| L116 | N10f | N10 | ancestor | فقه عمل اليوم والليلة 16 | الصلاة |
| L117 | N9a | — | no-match | فقه الإخلاص والأول والأولى | الله ثم النفس فالآخرون | التزكية |
| L118 | N11a | — | no-match | مراجعة + ثمرات صلاة الجماعة |
| L119 | N11a | — | no-match | مدارسة إجابات الجمهور حول ثمرات صلاة الجماعة 01 |
| L120 | N11a | N11a | exact | مدارسة إجابات الجمهور حول ثمرات صلاة الجماعة 02 |
| L121 | N11b | — | no-match | مجلس مفتوح لإجابة الأسئلة |
| L122 | N11b | N11b | exact | مجلس مفتوح لإجابة الأسئلة |
| L123 | N11b | N11b | exact | مجلس مفتوح لإجابة الأسئلة |
| L124 | N12a | — | no-match | خلاصات المجالس السابقة + تكليف قبل مجالس لتعارفوا |
| L125 | N12b | — | no-match | مجلس مفتوح لعرض إجابات الجمهور لتكليف خلاصات المجالس السابقة 01 |
| L126 | N12b | N12b | exact | مجلس مفتوح لعرض إجابات الجمهور لتكليف خلاصات المجالس السابقة 02 |
| L127 | N12b | — | no-match | مجلس مفتوح لعرض إجابات جمهور تكليف خلاصات المجالس السابقة 03 والأخير |
| L128 | T8a | — | no-match | مقدّمة + خطة المجالس + مدخل إلى فقه الأخلاق |
| L129 | T8a | T1 | misplaced | فقه الأخلاق 01 | أهميتها + أولياتها في مجالس سابقة + تعريفها |
| L130 | T1a1 | T1a | ancestor | فقه الأخلاق 02 | سورة الحجرات 01 |
| L131 | T1a1 | T1a1 | exact | فقه الأخلاق 03 | سورة الحجرات 02 |
| L132 | T1a1 | T1a1 | exact | فقه الأخلاق 04 | سورة الحجرات 03 |
| L133 | T1a1 | T1a1 | exact | فقه الأخلاق 05 | سورة الحجرات 04 |
| L134 | T1a1 | T1a1 | exact | فقه الأخلاق 06 | سورة الحجرات 05 |
| L135 | T1a1 | T1a1 | exact | فقه الأخلاق 07 | سورة الحجرات 06 |
| L136 | T1a1 | T1a1 | exact | فقه الأخلاق 08 | سورة الحجرات 07 |
| L137 | T1a1 | T1a1 | exact | فقه الأخلاق 09 | سورة الحجرات 08 |
| L138 | T1a1 | T1a | ancestor | فقه الأخلاق 10 | سورة الحجرات 09 | سوء الظن |
| L139 | T1a1 | T1a | ancestor | فقه الأخلاق 11 | سورة الحجرات 10 | التجسس |
| L140 | T1a1 | T1a | ancestor | فقه الأخلاق 12 | سورة الحجرات 11 | الغيبة |
| L141 | T1a2 | T1a | ancestor | فقه الأخلاق 13 | سورة الحجرات 12 | إجابة أسئلة الجمهور 01 |
| L142 | T1a2 | T1a2 | exact | فقه الأخلاق 14 | سورة الحجرات 13 | إجابة أسئلة الجمهور 02 |
| L143 | T1a2 | T1a2 | exact | فقه الأخلاق 15 | سورة الحجرات 14 | إجابة أسئلة الجمهور 03 |
| L144 | T1a2 | T1a2 | exact | فقه الأخلاق 16 | سورة الحجرات 15 | إجابة أسئلة الجمهور 04 |
| L145 | T1a3 | T1a | ancestor | فقه الأخلاق 17 | سورة الحجرات 16 | آية ﴿لتعارفوا﴾ 01 |
| L146 | T1a3 | T1a3 | exact | فقه الأخلاق 18 | سورة الحجرات 17 | آية ﴿لتعارفوا﴾ 02 |
| L147 | T1a3 | T1a | ancestor | فقه الأخلاق 19 | سورة الحجرات 18 | نهايات السورة |
| L148 | T1b1 | T1b1 | exact | فقه الأخلاق 20 | أصول الأخلاق 01 | الصدق 01 |
| L149 | T1b1 | T1b1 | exact | فقه الأخلاق 21 | أصول الأخلاق 02 | الصدق 02 |
| L150 | T1b1 | T1b1 | exact | فقه الأخلاق 22 | أصول الأخلاق 03 | الصدق 03 | مخادعات مع الله |
| L151 | T1b1 | T1b1 | exact | فقه الأخلاق 23 | أصول الأخلاق 04 | الصدق 04 | مخادعات |
| L152 | T1b1 | T1b1 | exact | فقه الأخلاق 24 | أصول الأخلاق 05 | الصدق 05 | مخادعات |
| L153 | T1b1 | T1b1 | exact | فقه الأخلاق 25 | أصول الأخلاق 06 | الصدق 06 | كيف أصدُق؟ مراتب |
| L154 | T1b1 | T1b1 | exact | فقه الأخلاق 26 | أصول الأخلاق 07 | الصدق 07 | كيف أصدُق؟ تطبيقات |
| L155 | T1b1 | T1b1 | exact | فقه الأخلاق 27 | أصول الأخلاق 08 | الصدق 08 | كيف أصدق؟ تطبيقات |
| L156 | T1b1 | T1b1 | exact | فقه الأخلاق 28 | أصول الأخلاق 09 | الصدق 09 | كيف أصدق؟ تطبيقات |
| L157 | T1b2 | T1b2 | exact | فقه الأخلاق 29 | أصول الأخلاق 10 | الصبر 01 |
| L158 | T1b2 | T1b2 | exact | فقه الأخلاق 30 | أصول الأخلاق 11 | الصبر 02 |
| L159 | T1b2 | T1b2 | exact | فقه الأخلاق 31 | أصول الأخلاق 12 | الصبر 03 |
| L160 | T1b2 | T1b2 | exact | فقه الأخلاق 32 | أصول الأخلاق 13 | الصبر 04 |
| L161 | T1b2 | T1b2 | exact | فقه الأخلاق 33 | أصول الأخلاق 14 | الصبر 05 |
| L162 | T1b3 | T1b3 | exact | فقه الأخلاق 34 | أصول الأخلاق 15 | فقه الرحمة 01 |
| L163 | T1b3 | T1b3 | exact | فقه الأخلاق 35 | أصول الأخلاق 16 | فقه الرحمة 02 كيف أرحم؟ |
| L164 | T1b3 | T1b3 | exact | فقه الأخلاق 36 | أصول الأخلاق 17 | فقه الرحمة 03 كيف أرحم؟ |
| L165 | T1b3 | T1b3 | exact | فقه الأخلاق 37 | أصول الأخلاق 18 | فقه الرحمة 04 كيف أرحم؟ نصوص |
| L166 | T1b3 | T1b3 | exact | فقه الأخلاق 38 | أصول الأخلاق 19 | فقه الرحمة 05 الصحابة |
| L167 | T1b3 | T1b3 | exact | فقه الأخلاق 39 | أصول الأخلاق 20 | فقه الرحمة 06 آثار وقصص |
| L168 | T1b3 | T1b3 | exact | فقه الأخلاق 40 | أصول الأخلاق 21 | فقه الرحمة 07 تطبيقات حياتية |
| L169 | T1b3 | T1b3 | exact | فقه الأخلاق 41 | أصول الأخلاق 22 | فقه الرحمة 08 تطبيقات حياتية |
| L170 | T1b3 | T1b3 | exact | فقه الأخلاق 42 | أصول الأخلاق 23 | فقه الرحمة 09 تطبيقات حياتية |
| L171 | T1b3 | T1b3 | exact | فقه الأخلاق 43 | أصول الأخلاق 24 | فقه الرحمة 10 تطبيقات حياتية |
| L172 | T1b3 | T1b | ancestor | فقه الأخلاق 44 | أصول الأخلاق 25 | إجابات الجمهور |
| L173 | T2a | T2a | exact | فقه الآخر 01 | لماذا الحديث عن الآخر الآن؟ وماذا عن محمد ﷺ؟ |
| L174 | T2a | T2a | exact | فقه الآخر 02 مقام الآخر في حياتنا | الحقوق والواجبات |
| L175 | T2a | T2a | exact | فقه الآخر 03 مقام الآخر في حياتنا | الحقوق والواجبات. |
| L176 | T3a | T3 | ancestor | فقه الاختلاف 01 ما هو الاختلاف؟ ما هو فقه الاختلاف؟ |
| L177 | T3a | T3 | ancestor | فقه الاختلاف 02 لماذا الاختلاف؟ ما أهميته؟ |
| L178 | T3a | T3 | ancestor | فقه الاختلاف 03 | لماذا فقه الاختلاف؟ ما أهميته؟ ما خطورة فقده؟ |
| L179 | T3a | T3 | ancestor | فقه الاختلاف 04 | لماذا تستصعب النفس فقه الاختلاف؟ |
| L180 | T3b | T3 | ancestor | فقه الاختلاف 05 | آيات قرآنية |
| L181 | T3b | T3b | exact | فقه الاختلاف 06 | آيات قرآنية |
| L182 | T3b | T3b | exact | فقه الاختلاف 07 | آيات قرآنية |
| L183 | T3b | T3b | exact | فقه الاختلاف 08 | آيات قرآنية |
| L184 | T3b | T3b | exact | فقه الاختلاف 09 | آيات قرآنية |

</details>

## `npm run sync-playlist -- --dry-run`

Where I ran it, `yt-dlp` is not installed, so the script behaves as the brief says:

```
{"error":"playlist-unreachable","detail":"yt-dlp is not installed or not on PATH (pip install yt-dlp)"}
exit 3
```

I also installed a throwaway copy of yt-dlp in a temporary folder, outside the repo. This laptop's Python 3.9 only allows yt-dlp 2025.10.14. With it on PATH:

```
{"added":[],"dryRun":true}
exit 0
```

That old yt-dlp returns only the first 100 playlist entries. The brief says the scheduled session's yt-dlp returns all 185. A shortened list is harmless: videos missing from it are simply not added that week. On those 100 real titles the parser matched the stored page on course number, title and series number for 98. The other two:
- **L028 «مجالس فقه النفس 028 | ونفس 00».** The title is right, but with nothing after «ونفس 00» the parser reads it as the title, not as a section. As a new lecture it would get `seriesNumber` empty instead of 0. This is a one-off.
- **L051 came back in English**: «Psychological Jurisprudence Sessions 051 | And the Soul 23 | …». YouTube sometimes sends a machine translation. The sync now asks yt-dlp for the original Arabic with `--extractor-args youtube:lang=ar`, and with it all 100 came back in Arabic in two tries out of two. Without it, a translated new title would be refused as `bad-title`, which is safe but not useful.

## `npm test`

```
 Test Files  20 passed (20)
      Tests  102 passed (102)
```

`tsc --noEmit` is clean and `npm run build` succeeds.

## Deviations from the brief

1. **Segment match: the branch that matches the most segments wins.** Example: «فقه الأخلاق 34 | أصول الأخلاق 15 | فقه الرحمة 01» names T1, T1b and T1b3 (three segments, one branch) and T9 (one segment). The brief's rule calls that ambiguous, which would refuse L162 to L168. Now the T1 branch wins, three to one. The brief's own example «فقه الرحمة 01 | كيف أرحم؟» is one to one and is still `ambiguous`.
2. **A third rule: the next number of a numbered run.** If no topic is named and the first segment continues the last lecture's run, for example «فقه القول أو لسان النفس 07 | …» after «… 06 | …», the lecture goes to the last lecture's **topic**, not its subtopic. Runs cross subtopics: L042 left N3a for N3b, and L087 left N7a for N7b. Putting the lecture under the topic keeps it in the right branch, and the owner can move it into a subtopic. The brief's rule 1, which needs the same title apart from numbers, still goes to the last lecture's own parent, as the brief says.
3. **The brief's T8 is T9 in the content.** فقه الرحمة is `T9`, and `T8` is مقدمة. The test uses T9.
4. **yt-dlp is called with `--extractor-args youtube:lang=ar`**, for the translation problem above.
5. **More error codes.** `bad-title` covers a title not of the form «مجالس فقه النفس <n> | …». `unknown-parent` covers a `--parent` that is not a section, topic or subtopic. Both mean the run needs the owner, and `sync-playlist` exits 2 for them. Usage errors and unexpected failures exit 1.
6. **Dry runs add `"dryRun":true`** to the output, so a dry run is never mistaken for a real one.
7. **Rebuilding the old titles for the test.** The middle segment is left out when the page has no series number. The six المدخل lectures have `series: المدخل` but no number, and the real playlist titles have no section segment for them.

## Assumptions and known issues

- `series` is stored as the map spells the section: إقرأ, not the playlist's اقرأ. Without a section segment it is the parent's section title, so it is never empty.
- A lecture placed at a topic that has subtopics, for example `T3`, shows under the topic itself until the owner moves it. Since rule 4 (below) this happens only when the title names the topic and does not continue the last lecture's run.
- All or nothing applies to placing the lectures. If writing fails partway through a run, for example on a full disk, the files written before the failure stay. Nothing is deleted.
- The scheduled task itself is not part of this branch.

## Change on 2026-11-06: follow the last lecture into its subtopic

L185 «فقه الاختلاف 10 | أحاديث نبوية» came after L184 «فقه الاختلاف 09 | آيات قرآنية» in T3b «نصوص من الوحي». Its title names only the topic, so rule 2 put it on T3, beside T3a and T3b. The owner asked that this not happen again.

**Rule 4.** When the place found by rules 2 or 3 is the last lecture's own parent or a topic or subtopic above it, and the title continues that lecture's numbered run (the same words before the number in its first segment), the lecture goes to the last lecture's parent. A subtopic the title names outright still wins, because it is not above the last lecture. Deviation 2 above (the run goes to the topic) is replaced by this.

Replayed on the 184 lectures, as above:

| result | before | now |
|---|---|---|
| exact parent | 99 | 131 |
| an ancestor of the parent | 45 | 3 |
| refused | 38 | 38 |
| placed elsewhere | 2 | 12 |

The ten new «placed elsewhere» lectures each open a new subtopic in the middle of a run, and the title gives no sign of it: L042, L087, L090, L102, L107, L109, L112, L141, L145, L180. Rule 4 puts each in the previous subtopic. In real use the new subtopic often does not exist yet when its first lecture arrives, so no rule could place it there. The Friday report names the place of every lecture it adds, so such a lecture is moved with نقل تحت. `tests/resolve.test.ts` pins the new list.

