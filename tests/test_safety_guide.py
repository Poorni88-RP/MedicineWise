import unittest

from safety_guide import answer_safety_question


class SafetyGuideTests(unittest.TestCase):
    def test_routes_general_questions_to_education_topics(self):
        examples = {
            "How should I store medicine?": "storage",
            "How do I dispose of unused tablets?": "disposal",
            "What should I know about expiry dates?": "expiry",
            "What if I missed a dose?": "missed_dose",
        }
        for question, expected_topic in examples.items():
            with self.subTest(question=question):
                result = answer_safety_question(question)
                self.assertEqual(result["topic"], expected_topic)
                self.assertTrue(result["answer"])

    def test_does_not_make_personal_treatment_decision(self):
        result = answer_safety_question("Should I stop my prescribed medicine?")

        self.assertEqual(result["topic"], "professional_advice")
        self.assertIn("cannot assess", result["answer"])
        self.assertIn("pharmacist", result["answer"])
        self.assertIn("detected", result)
        self.assertIn("decision_basis", result)
        self.assertIn("recommendation", result)
        self.assertIn("learning", result)

    def test_explains_topic_match_and_keeps_expiry_guidance_educational(self):
        result = answer_safety_question("What should I know about expiry dates?")

        self.assertEqual(result["topic"], "expiry")
        self.assertIn("expiry", result["detected"].lower())
        self.assertIn("phrase", result["why"])
        self.assertIn("keyword matching", result["decision_basis"])
        self.assertIn("pharmacist", result["recommendation"])
        self.assertIn("month's final calendar day", result["learning"])
        self.assertNotIn("Do not use", result["answer"])
        self.assertNotIn("replacement", result["recommendation"])

    def test_rejects_empty_and_overlong_questions(self):
        with self.assertRaises(ValueError):
            answer_safety_question("  ")
        with self.assertRaises(ValueError):
            answer_safety_question("x" * 501)


if __name__ == "__main__":
    unittest.main()
