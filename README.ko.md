# Quick Tray

[English](README.md) · **한국어**　|　Windows · Obsidian 1.8.7 이상

Obsidian을 트레이에 숨겨 두고, 어떤 앱에서든 **Ctrl + Shift + Q**로 바로 메모하세요.

[Obsidian에서 설치하기](https://community.obsidian.md/plugins/quick-tray) · [최신 릴리스](https://github.com/GOODJINC/obsidian-quick-tray/releases/latest)

![Quick Tray 트레이 메뉴와 빠른 노트 작성 창](assets/screenshot.png)

## 첫 메모 저장하기

1. Obsidian **설정 → 커뮤니티 플러그인**에서 **Quick Tray**를 검색해 설치하고 활성화하세요.
2. **Ctrl + Shift + Q**를 누르고 제목과 내용을 입력하세요.
3. **Ctrl + Enter**를 누르면 보관함의 **Quick Notes** 폴더에 노트가 저장되고 열립니다.

> 저장 후에도 창을 숨겨 두려면 **설정 → Quick Tray → 생성한 노트 열기**를 끄세요.

## 트레이와 단축키

기본 설정에서는 **X**를 눌러도 Obsidian이 계속 실행됩니다. Windows 작업 표시줄의 시계 옆에서 트레이 아이콘을 찾으세요. 보이지 않으면 **∧**를 눌러 보세요.

| 원하는 동작 | 기본 단축키 |
| --- | --- |
| 빠른 노트 작성 | `Ctrl + Shift + Q` |
| 빠른 검색 | `Ctrl + Shift + K` |
| Obsidian 창 열기 또는 숨기기 | `Ctrl + Shift + O` |

아이콘을 **왼쪽 클릭**하면 창을 열거나 숨깁니다. **오른쪽 클릭**하면 메모, 검색, 재시작, 종료 메뉴가 열립니다. 완전히 종료하면 단축키도 꺼집니다.

## 내게 맞게 설정하기

<details>
<summary><strong>노트를 연도별·월별 폴더에 저장하려면?</strong></summary>

**설정 → Quick Tray**에서 아래 두 항목을 바꾸세요.

| 항목 | 입력 예시 |
| --- | --- |
| 빠른 노트 위치 | `Quick Notes/{{year}}/{{month}}` |
| 빠른 노트 이름 규칙 | `{{date}} - {{title}}` |

**저장 예시**　`Quick Notes/2026/03/2026-03-05 - 회의 메모.md`

입력칸 아래 버튼을 눌러 원하는 값을 넣고 **저장 경로 미리보기**에서 확인하세요.

| 넣을 값 | 사용할 표시 | 결과 예시 |
| --- | --- | --- |
| 연·월·일 | `{{year}}` · `{{month}}` · `{{day}}` | 2026 · 03 · 05 |
| 시·분·초 | `{{hour}}` · `{{minute}}` · `{{second}}` | 14 · 35 · 09 |
| 날짜 | `{{date}}` | 2026-03-05 |
| 시각 | `{{time}}` | 14-35 |
| 날짜와 시각 | `{{timestamp}}` | 20260305143509 |
| 제목 (파일 이름 전용) | `{{title}}` | 회의 메모 |

저장 시각을 기준으로 폴더가 자동 생성됩니다. 같은 이름이 있으면 새 파일에 번호를 붙여 원본을 보존합니다.

</details>

<details>
<summary><strong>단축키가 작동하지 않거나 다른 키로 바꾸고 싶다면?</strong></summary>

Obsidian이 실행 중인지 확인하세요. **설정 → Quick Tray → 전역 단축키**에서 기존 단축키를 클릭하고 새 키 조합을 누르세요. `Esc`로 변경을 취소하고 `×`로 단축키를 해제할 수 있습니다.

다른 앱이나 보관함에서 이미 사용 중인 조합은 피하세요. 트레이 아이콘에 마우스를 올리면 보관함 이름이, 오른쪽 클릭하면 저장 폴더가 표시됩니다.

</details>

<details>
<summary><strong>검색 대신 빠른 전환기를 열려면?</strong></summary>

**설정 → Quick Tray → 빠른 검색 동작**에서 **빠른 전환기**를 선택하세요. 이제 `Ctrl + Shift + K`로 파일 이름을 검색해 열 수 있습니다.

</details>

<details>
<summary><strong>직접 설치하거나 업데이트하려면?</strong></summary>

1. [최신 릴리스](https://github.com/GOODJINC/obsidian-quick-tray/releases/latest)의 **Assets**에서 `main.js`, `manifest.json`, `styles.css`를 받으세요.
2. Obsidian을 완전히 종료하고 보관함 안의 `.obsidian/plugins/quick-tray/` 폴더에 세 파일을 넣으세요. 폴더가 없으면 만드세요.
3. Obsidian을 다시 열고 **커뮤니티 플러그인**에서 Quick Tray를 활성화하세요.

업데이트할 때는 개인 설정이 담긴 `data.json`을 그대로 두세요.

</details>
