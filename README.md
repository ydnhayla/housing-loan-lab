# 청약 가점 & 주담대 한도 계산소 (Housing Loan Lab)

- 라이브: https://ydnhayla.github.io/housing-loan-lab/
- 저장소: https://github.com/ydnhayla/housing-loan-lab
- 기준: 2026년 12월 (가점표 개정 2026.11.24., 스트레스 DSR 2026년 하반기, 정책자금 2026년 12월 공시)
- 구성: `index.html`(계산기 3탭) · `guide.html`(계산 기준) · `about.html` · `privacy.html` · `404.html`

## 기능
1. **청약 가점 84점** — 만 30세(그 전 혼인 시 혼인신고일)·주택 처분일 기준 무주택기간(32점), 부양가족수(35점), 청약통장 가입기간(17점, 배우자 50% 최대 3점)을 더하고 다음 점수까지 남은 기간을 안내.
2. **주담대 한도** — 스트레스 DSR(수도권 3.0%p~·지방 0.75%p, 8개 금리유형), DSR 40/50%, LTV(규제 40·비규제 70·생애최초 80%), 총액 상한(6·4·2억), 만기 30년 제한을 반영해 최종 한도·월 상환액·필요 자기자금 계산.
3. **정책자금** — 디딤돌대출·아낌e 보금자리론의 소득·주택가격·면적 요건 판정과 한도·금리·월 상환액 비교(정책자금은 DSR 미적용, LTV·DTI 심사).

## 원칙
- 서버·비용 0원(정적 GitHub Pages), 외부 도메인 요청 0건, 광고·추적 스크립트 0건
- 입력값은 localStorage에만 저장, 초기화 버튼 제공
- 모든 문구·SVG·이미지 자체 제작

## 개발
```bash
python3 tests/run.py          # 계산 엔진 테스트(quickjs, 83개)
LD_LIBRARY_PATH=/workspace/local-libs/usr/lib/x86_64-linux-gnu:/workspace/local-libs/lib/x86_64-linux-gnu \
  python3 tools/test-site.py  # Playwright 실브라우저 QA(81개)
python3 tools/make_images.py  # 파비콘·OG 이미지 재생성
```

## 근거
- 「주택공급에 관한 규칙」 [별표 1] 가점제 적용기준(개정 2026.11.24.)
- 금융위원회 스트레스 DSR 3단계 시행방안(2025.5.20.), 10·15 대책(2025.10.16. 시행)
- 은행연합회 스트레스금리 공시(2026.6.30.), 금융위 가계부채 점검회의(2026.12.10.)
- 주택도시기금 내집마련 디딤돌대출, 한국주택금융공사 아낌e 보금자리론 안내(2026.12.)
