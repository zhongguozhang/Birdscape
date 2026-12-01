"""Test the xeno-canto request and cache contract without a live credential."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import provenance


with TemporaryDirectory() as tmp:
    cache = Path(tmp)
    token = 'testing-key-never-persisted'
    dummy = {'recordings': [{'id': '101', 'rec': 'Fixture recordist', 'gen': 'Pica', 'sp': 'serica',
                             'lic': '//creativecommons.org/licenses/by-nc-sa/4.0/', 'irrelevant': token}]}
    calls = []

    def fetch(url, _limit):
        calls.append(url.split('?')[0])
        assert parse_qs(urlsplit(url).query) == {'query': ['nr:101'], 'key': [token]}
        return json.dumps(dummy).encode(), None

    with patch.object(provenance, 'fetch', fetch):
        assert provenance.xc_metadata('XC101', cache, True, '') == (None, 'XC_API_KEY_MISSING')
        assert provenance.xc_metadata('XC101', cache, False, token) == (None, 'XC_FETCH_NOT_REQUESTED')
        assert not calls
        result, failure = provenance.xc_metadata('XC101', cache, True, token)
        assert failure is None and result['license'] == 'CC-BY-NC-SA-4.0'
        assert result['originalSource'] == 'https://xeno-canto.org/101' and result['scientific'] == 'Pica serica'
        assert provenance.xc_metadata('XC101', cache, False, '') == (result, None)
        assert calls == [provenance.XC]
        assert all(token.encode() not in path.read_bytes() for path in cache.rglob('*.json'))
    dummy['recordings'][0]['lic'] = 'https://creativecommons.org/licenses/by-nd/4.0/'
    assert provenance.sanitize_xc(json.dumps(dummy), 'XC101')['license'] is None
    with patch.object(provenance, 'fetch', return_value=(None, 'HTTP_403')):
        assert provenance.xc_metadata('XC102', cache, True, token) == (None, 'HTTP_403')
        assert not (cache / 'xc/XC102.json').exists()
print('Mocked XC ID lookup, licence mapping, cache resume and credential handling passed')
