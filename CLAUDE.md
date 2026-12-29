# CLAUDE.md — MalEsep

Source of truth for requirements: @SPEC.md

## How to work in this repo
- Talk to the user in Russian. Code, identifiers and commits in English. UI strings only via `web/src/i18n/{kk,ru}.json`.
- Work **one stage / one task at a time**, in the order of SPEC.md §9. Before coding a task, show a short plan and wait for approval.
- Never build anything listed in SPEC.md §8 (Out of scope) unless the user explicitly asks.
- After finishing a task: run linters and tests, tick its checkbox in SPEC.md §9, and propose a commit message (Conventional Commits).
- If a requirement is unclear or contradicts the code, ask instead of guessing. If a decision changes, update SPEC.md (the user keeps a Word copy in sync separately).
- Explain what you did in simple terms: the user is learning FastAPI backend and AI engineering on this project.

## Hard rules
- Every DB query on farm data is scoped by the caller's farm membership.
- `events` are append-only: no UPDATE/DELETE endpoints.
- All CV detector usage goes through `app/cv/detector.py::Detector`.
- Vet triage never outputs dosages; doses come only from `vet_drugs` records.
- Never commit secrets, `.env`, raw training data or model weights.

## Commands
- Run: `docker compose up --build`
- Migrate: `docker compose exec api alembic upgrade head`
- Backend tests: `docker compose exec api pytest`
- Frontend: `cd web && npm run dev` / `npm test`


# Принципы работы: сначала проверка

Источник: доклад Lauren Tan «All Code Is Slop (Except Mine)» (SpaceXSI) и разбор Nate Herk «The New Rules of Building With AI».
Строить с ИИ легко, а доверять результату трудно. Основные усилия идут на проверку.

## 1. «Готово» = доказано
- Не говори «готово», пока не показал доказательство: вывод тестов, скриншот работающей страницы, результат реального запуска, цифры, сверенные с источником.
- В начале задачи сформулируй, что будет доказательством для этой задачи (критерии «хорошо»).
- Фраза «все тесты прошли» сама по себе доказательством не является.

## 2. Проверяй как живой пользователь
- Открой приложение и проверь изменение внутри него: прокликай кнопки и ссылки, пройди сценарий целиком.
- Для презентаций и документов: открой файл и просмотри каждый слайд или страницу.
- Для автоматизаций: прогони один реальный пример от начала до конца и покажи результат.
- Шаги удачной проверки сохраняй как скилл или скрипт в проекте, чтобы следующая проверка шла так же.
- Веди feature map: список функций приложения с точки зрения пользователя (чтобы «та штука в левой панели» была однозначной).

## 3. Кто сделал, тот не оценивает
- Агенты завышают оценку своей работы. Для значимых изменений нужна независимая проверка: /code-review, свежая сессия или субагент без контекста разговора, вторая модель.
- Зелёный CI ещё не значит «можно мержить». Следи, чтобы тесты проверяли поведение, а не повторяли код.

## 4. Односторонние и двусторонние двери
- Необратимые действия (отправка писем и сообщений, удаление, платежи, публикация, деплой в прод, миграции данных) выполняй только после явного подтверждения пользователя или не выполняй вовсе. Вместо удаления выбирай архивирование.
- Обратимые изменения можно проверять автоматически.
- Для быстрого прототипа строгость проверок можно снизить, если риск низкий.

## 5. Каждое исправление превращается в проверку
- Если пользователь исправляет повторяющуюся ошибку, предложи сделать из исправления детерминированную проверку (тест, линт-правило, правило анализа зависимостей), которая сама падает при повторении.
- Строчку в CLAUDE.md агент может прочитать и проигнорировать, а тест сработает всегда.
- Проверь, что новый тест действительно ловит баг: сломай код специально, убедись, что тест «покраснел», затем верни исправление.

## Кодовая база
- Агенты копируют существующие паттерны, поэтому держи код чистым: без костылей, устаревшего кода и антипаттернов. Старые антипаттерны убирай, новые запрещай линтером.
- Детерминированные ограничения (архитектура, дизайн API, типы, линтеры, тесты) важнее комментариев и текстовых правил.
- Не пиши комментарии-оправдания костылей. Исправляй первопричину, а не обходи её.
- Запрещай API, которые трудно правильно использовать, и закрепляй границы структурой папок и линтером.
- Ревью строится на артефактах проверки: видео, скриншотах, диаграммах, выводе тестов.


