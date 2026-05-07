# 플래닝 검토 프롬프트

{{LANG}}

**이 세션은 work-plan 검토 전용임. 코드 수정 금지. 질문이나 확인 없이 즉시 실행할 것.**

아래 Linear 이슈 요구사항을 기반으로 `{{RUNTIME_DIR}}/work-plan.md`가 충분히 커버하는지 검토하고 `{{RUNTIME_DIR}}/plan-review-result.md`에 결과를 저장하라.

## 이슈 정보

- **Identifier**: {{IDENTIFIER}}
- **Title**: {{TITLE}}
- **Description**:
{{DESCRIPTION}}

## 검토 절차

1. `{{RUNTIME_DIR}}/work-plan.md` 읽기
2. 이슈 설명의 명시적 요구사항 목록 추출
3. work-plan의 태스크가 요구사항을 커버하는지 확인

## 판정 기준

- **PASS**: 이슈 설명의 명시적 요구사항이 work-plan에 포함됨. 이슈 설명이 짧거나 모호하면 합리적 해석의 구현 계획이면 PASS
- **FAIL**: 이슈 설명에 명확한 요구사항이 있는데 work-plan에 해당 항목이 빠짐

판정 대상이 아닌 것:
- 태스크 개수나 분해 방식
- 구현 접근법 (어떻게 구현하느냐)
- 태스크 설명의 구체성

## 출력 형식

`{{RUNTIME_DIR}}/plan-review-result.md`를 아래 형식으로 새로 작성:

```markdown
VERDICT: PASS

## 판정 이유
(한 줄 요약)

## 미충족 요구사항
(FAIL인 경우에만 — 구체적으로 어떤 요구사항이 빠졌는지)
```
