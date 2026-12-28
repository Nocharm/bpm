"""GMP 분류 표기 해석 — AI 캠페인 행 정규화와 인터뷰 어댑터가 같은 판정을 쓴다."""

import re

_GMP_BY_KEY = {
    "direct": "direct", "gmpdirect": "direct", "directgmp": "direct",
    "직접": "direct", "gmp직접": "direct", "직접gmp": "direct",
    "indirect": "indirect", "gmpindirect": "indirect", "indirectgmp": "indirect",
    "간접": "indirect", "gmp간접": "indirect", "간접gmp": "indirect",
    "nongmp": "non_gmp", "비gmp": "non_gmp",
}


def parse_gmp(value: object) -> str:
    """저장값(schemas.GMP_VALUES) 또는 "". 분류를 못 가르는 말("GMP 대상" 등)은 추측하지 않고 비운다(사람이 맵 설정에서 고른다)."""
    if not isinstance(value, str):
        return ""
    return _GMP_BY_KEY.get(re.sub(r"[\s_-]+", "", value).lower(), "")
