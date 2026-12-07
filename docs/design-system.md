# Vorelio — guia visual v2

## Direção de marca

**Vorelio é um espaço de comunidade com clima editorial e acolhedor.** A identidade combina azul-ardósia profundo, violeta elétrico e menta clara: tecnológica sem parecer neon gamer, distinta do Discord e legível por longos períodos. Tom de voz direto, humano e sem jargão.

## Paleta / tokens

| Token             |    Escuro |     Claro | Uso                       |
| ----------------- | --------: | --------: | ------------------------- |
| `--canvas`        | `#0C1320` | `#F4F7FB` | Fundo principal           |
| `--surface-1`     | `#121D2C` | `#FFFFFF` | Navegação, cards base     |
| `--surface-2`     | `#18263A` | `#EAF0F7` | Cards elevados, composer  |
| `--surface-3`     | `#22334B` | `#DDE7F2` | Hover, menus e campos     |
| `--accent`        | `#9B8CFF` | `#6857E8` | Ação primária e seleção   |
| `--accent-strong` | `#B4A9FF` | `#5746D6` | Hover e destaque          |
| `--secondary`     | `#62DCC6` | `#168D83` | Voz, presença, acentos    |
| `--text`          | `#F3F6FC` | `#17243A` | Texto principal           |
| `--text-soft`     | `#B2BED0` | `#52657E` | Texto secundário          |
| `--text-muted`    | `#8190A7` | `#71839A` | Metadados e dicas         |
| `--success`       | `#5AD5A5` | `#16875F` | Sucesso / online          |
| `--warning`       | `#F4BD69` | `#A56708` | Aviso / idle              |
| `--danger`        | `#F18491` | `#C44558` | Erros e ações destrutivas |
| `--border`        | `#2B3B51` | `#DCE4EE` | Divisores e contornos     |

O CTA usa o gradiente `linear-gradient(115deg, #8D82F5, #63DCC6)`. As superfícies mantêm três níveis de profundidade; nenhum fundo usa preto puro.

## Tipografia

- **Interface:** Inter, 400/500/600/700.
- **Títulos e marca:** Plus Jakarta Sans, 600/700/800.
- Escala: 12 (metadados), 14 (corpo compacto), 16 (corpo), 20 (título de card), 32 (seção), 52 (hero responsivo).
- Títulos grandes: tracking entre -0.01em e -0.02em, line-height 1.15–1.25; subtítulos 1.3–1.4; parágrafos 1.5–1.7.
- Texto de interface usa line-height entre 1.45 e 1.65; títulos fluidos usam `clamp()`.

## Componentes base

- **Button:** `primary` (gradiente, alto contraste), `secondary` (surface-2), `ghost` (sem fundo), `danger`; alturas 36/44/52 px; foco visível; estados hover/pressed/disabled/loading.
- **Input:** label persistente/flutuante, surface-2, contorno de foco violeta, erro e ajuda em texto — nunca só por cor.
- **Card:** surface-1 ou glass sutil, borda 1 px, raio 16–20 px, sombra curta.
- **Modal:** backdrop translúcido com blur leve, surface-1, raio 20 px; Escape e botão de fechar.
- **Avatar:** componente único em 24/32/40/80/128 px, máscara circular ou raio do tema, loading skeleton, fallback com iniciais, indicador de presença e aviso discreto para fontes abaixo de 256 px.
- **Badge:** compacto, com texto e ícone Lucide; cores de cargo/status respeitam contraste.
- **Toast:** canto inferior, ícone + mensagem clara, fecha automaticamente e pode ser dispensado.

## Layout e movimento

- Escala obrigatória de espaçamento, usada em todo `margin`, `padding` e `gap`: `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 24px`, `--space-6: 32px`, `--space-7: 48px`, `--space-8: 64px`, `--space-9: 96px`. Sem valores isolados nesses três tipos de propriedade.
- Utilitários reutilizáveis: `Stack`, `Container` e `Section` em `src/components/ui/Layout.tsx`.
- Grid do workspace: rail 72 px · canais 248 px · chat flexível · membros 240 px.
- Raios de 8/12/16/24 px; containers centralizados com gutter 48 px no desktop e 24 px no celular.
- Animações de 180 ms; feedback de hover discreto, sem deslocamentos bruscos.
- Em celular, rails viram drawers e uma barra inferior mantém acesso aos principais destinos.
- `prefers-reduced-motion` reduz transições e remove movimento decorativo.

## Acessibilidade

Foco de teclado sempre visível, contraste AA, controles com nome acessível, áreas de toque mínimas de 40 px, estados acompanhados por texto/ícone e movimento respeitando a preferência do sistema.
