from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

spec = spec_from_file_location('isomo_python_api', Path(__file__).resolve().parents[1] / 'api' / 'python.py')
module = module_from_spec(spec)
spec.loader.exec_module(module)
analyse_response = module.analyse_response
make_study_plan = module.make_study_plan


def test_study_plan_has_seven_days_and_valid_focus():
    plan = make_study_plan({
        "weakestArea": "Listening",
        "dailyMinutes": 30,
        "targetScore": 125,
    })
    assert len(plan["days"]) == 7
    assert plan["priorityArea"] == "Listening"
    assert plan["dailyMinutes"] == 30
    assert plan["targetScore"] == 125
    assert all(day["minutes"] == 30 for day in plan["days"])


def test_study_plan_clamps_inputs_and_unknown_skill():
    plan = make_study_plan({
        "weakestArea": "Unknown",
        "dailyMinutes": 1,
        "targetScore": 999,
    })
    assert plan["priorityArea"] == "Reading"
    assert plan["dailyMinutes"] == 15
    assert plan["targetScore"] == 160


def test_study_plan_rejects_non_numeric_settings():
    try:
        make_study_plan({"dailyMinutes": "many"})
    except ValueError as error:
        assert "numbers" in str(error)
    else:
        raise AssertionError("Expected invalid numeric input to be rejected")


def test_response_analysis_returns_actionable_feedback():
    result = analyse_response({
        "area": "Writing",
        "response": "The library supports learners. However, it also provides access to technology. Students can therefore study independently.",
    })
    assert result["wordCount"] > 10
    assert result["sentenceCount"] == 3
    assert "however" in result["transitionsFound"]
    assert result["disclaimer"].startswith("This is a basic")


def test_response_analysis_rejects_too_short_text():
    try:
        analyse_response({"response": "Too short"})
    except ValueError as error:
        assert "10 characters" in str(error)
    else:
        raise AssertionError("Expected short response to be rejected")
