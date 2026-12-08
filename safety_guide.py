import re
from typing import Dict


_TOPICS = (
    (
        "disposal",
        ("dispose", "disposal", "throw away", "leftover", "unused", "flush", "bin"),
        "Safe disposal",
        "Medicine disposal rules can differ by product and location. Follow the package and local official guidance; do not assume every medicine belongs in the same kind of waste.",
        "Ask a pharmacy or local waste authority about take-back options and follow their local instructions.",
        "A pharmacy or local waste authority can tell you which disposal options are available where you live.",
    ),
    (
        "storage",
        ("store", "storage", "keep", "heat", "moisture", "refrigerat", "fridge"),
        "Storage basics",
        "Storage directions vary. Check the label or leaflet, keep medicines in their original packaging, and keep them away from children and pets. A refrigerator is not right for every medicine.",
        "Read the product's storage directions; ask a pharmacist if they are missing or unclear.",
        "For example, one product may need refrigeration while another should be kept at room temperature. Follow each product's own label.",
    ),
    (
        "expiry",
        ("expired", "expiry", "expire", "out of date", "past date"),
        "Expiry dates",
        "An expiry date is printed on the product packaging. If only a month and year are shown, this tracker uses that month's final calendar day for its date reminder. It cannot verify the package or assess the medicine.",
        "Check the physical package and ask a pharmacist or healthcare professional before making any decision about a specific medicine.",
        "A month-only date is different from a date written with a day. The tracker uses the month's final calendar day as a reminder rule, not as a personal use decision.",
    ),
    (
        "missed_dose",
        (
            "missed dose",
            "missed a dose",
            "forgot dose",
            "forgot a dose",
            "skip dose",
            "double dose",
            "miss a dose",
        ),
        "Missed doses",
        "Instructions after a missed dose depend on the specific medicine and situation. This coach cannot decide what you should take or when.",
        "Check the medicine's leaflet or contact a pharmacist or prescriber before deciding what to do.",
        "There is no single missed-dose rule that applies to every medicine. The product instructions matter.",
    ),
    (
        "children",
        ("child", "children", "kid", "swallowed", "ingested"),
        "Medicine around children",
        "Store medicines securely, out of sight and reach of children and pets. A possible accidental swallowing needs advice from a qualified local service.",
        "If a child may have swallowed medicine, contact your local poison information or urgent healthcare service now; use emergency services for severe symptoms.",
        "Child-resistant packaging is not child-proof. Safe storage means keeping medicines secured and out of reach.",
    ),
    (
        "interactions",
        ("interaction", "combine", "together", "mix", "supplement", "side effect"),
        "Interactions and side effects",
        "Whether medicines, supplements, or foods can be used together depends on the products and the person. This general coach cannot check an individual's interactions or side effects.",
        "Ask a pharmacist or prescriber to review the specific products before making a decision.",
        "Bring the names or packages of all medicines and supplements when you ask a professional to review them.",
    ),
    (
        "safe_use",
        ("use safely", "use medicine", "take medicine", "medicine safely", "label", "dose", "dosage"),
        "Responsible use",
        "Product and prescription directions are specific to the medicine and person. This coach cannot choose a dose or make a treatment decision.",
        "Read the current package and prescription instructions; contact a pharmacist or prescriber when anything is unclear.",
        "Check the medicine name and directions on the package each time, and keep prescription medicines for the person they were prescribed for.",
    ),
)


def answer_safety_question(question: str) -> Dict:
    if not isinstance(question, str):
        raise ValueError("Question must be text")
    question = question.strip()
    if not question:
        raise ValueError("Enter a general medicine-safety question")
    if len(question) > 500:
        raise ValueError("Question must be 500 characters or fewer")

    normalized = re.sub(r"\s+", " ", question.casefold())
    for topic, keywords, title, answer, recommendation, learning in _TOPICS:
        matched_keyword = next(
            (keyword for keyword in keywords if keyword in normalized),
            None,
        )
        if matched_keyword:
            return {
                "topic": topic,
                "title": title,
                "answer": answer,
                "detected": f"This looks like a general question about {title.lower()}.",
                "why": f"The question included the phrase '{matched_keyword}'.",
                "decision_basis": (
                    "The coach uses local keyword matching to choose a reviewed topic. "
                    "It does not assess a person, a product, or a treatment."
                ),
                "recommendation": recommendation,
                "learning": learning,
            }

    return {
        "topic": "professional_advice",
        "title": "Ask a qualified professional",
        "answer": "I can explain general storage, expiry, disposal, and responsible-use habits, but I cannot assess a person's medicine, dose, diagnosis, or treatment. Check the package leaflet and ask a pharmacist or prescriber about a specific medicine.",
        "detected": "This question may need advice about a specific person or medicine.",
        "why": "It did not clearly match one of the coach's general learning topics.",
        "decision_basis": (
            "The coach uses local keyword matching and cannot assess personal medical "
            "details or make treatment decisions."
        ),
        "recommendation": (
            "Check the package leaflet and ask a pharmacist or prescriber before making "
            "a decision about a specific medicine."
        ),
        "learning": (
            "General safety information is not a substitute for advice about an "
            "individual medicine or person."
        ),
    }
