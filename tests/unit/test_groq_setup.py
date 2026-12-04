import os
from unittest.mock import patch

import pytest
from jarvis.cli import app, save_groq_key
from typer.testing import CliRunner


def test_hidden_key_setup_preserves_env_and_never_prints_key(monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    (tmp_path / ".env").write_text("OTHER_SETTING=keep\nGROQ_API_KEY=gsk_OLD_SECRET_VALUE\n")
    key = "gsk_TEST_SECRET_DO_NOT_PRINT"
    with patch("jarvis.cli.getpass.getpass", return_value=key):
        result = CliRunner().invoke(app, ["groq", "configure"])
    assert result.exit_code == 0 and key not in result.output
    text = (tmp_path / ".env").read_text()
    assert "OTHER_SETTING=keep" in text and text.count("GROQ_API_KEY=") == 1
    if os.name != "nt":
        assert (tmp_path / ".env").stat().st_mode & 0o777 == 0o600
    with pytest.raises(Exception):
        save_groq_key("gsk_injected\nOTHER=value")


def test_no_key_check_is_actionable_and_does_not_generate_completion(monkeypatch, tmp_path):
    monkeypatch.setenv("JARVIS_HOME", str(tmp_path))
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    result = CliRunner().invoke(app, ["groq", "check", "--json"])
    assert result.exit_code == 1 and "jarvis groq configure" in result.output
