from fastapi.testclient import TestClient

from Backend.main import app

client = TestClient(app)


class _QueryOK:
    def __init__(self, data):
        self._data = data

    def select(self, *_args, **_kwargs):
        return self

    def limit(self, *_args, **_kwargs):
        return self

    def eq(self, *_args, **_kwargs):
        return self

    def order(self, *_args, **_kwargs):
        return self

    def insert(self, *_args, **_kwargs):
        return self

    def execute(self):
        class _Result:
            data = self._data

        return _Result()


class _FakeDB:
    def __init__(self, users):
        self.users = users

    def table(self, name):
        if name == "users":
            return _QueryOK(self.users)
        return _QueryOK([])


class _BrokenQuery:
    def select(self, *_args, **_kwargs):
        raise RuntimeError("relation users does not exist")


class _BrokenDB:
    def table(self, _name):
        return _BrokenQuery()


def test_register_rejects_weak_password_demo_mode(monkeypatch):
    # No DB configured: validate schema-level password hardening still applies.
    monkeypatch.setattr("Backend.routers.auth.get_db", lambda: None)

    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "hardening@meticura.ai",
            "password": "weakpass",
            "full_name": "Hardening User",
        },
    )

    assert response.status_code == 422


def test_login_rejects_unknown_user_when_db_available(monkeypatch):
    # DB available and migrated but user is missing: must return 401.
    monkeypatch.setattr("Backend.routers.auth.get_db", lambda: _FakeDB(users=[]))

    response = client.post(
        "/api/v1/auth/login",
        data={"username": "nouser@meticura.ai", "password": "StrongPass123"},
    )

    assert response.status_code == 401


def test_auth_endpoints_return_503_on_missing_users_table(monkeypatch):
    # Simulate missing users table migration.
    monkeypatch.setattr("Backend.routers.auth.get_db", lambda: _BrokenDB())

    # Clear the table-column cache so the broken DB is actually probed.
    from Backend.services.db_manager import _table_ok_cache
    _table_ok_cache.clear()

    register_response = client.post(
        "/api/v1/auth/register",
        json={
            "email": "migration@meticura.ai",
            "password": "StrongPass123",
            "full_name": "Migration User",
        },
    )
    assert register_response.status_code == 503

    login_response = client.post(
        "/api/v1/auth/login",
        data={"username": "migration@meticura.ai", "password": "StrongPass123"},
    )
    assert login_response.status_code == 503
