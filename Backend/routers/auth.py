from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt as pyjwt
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm

from ..core.config import settings
from ..models.auth_schemas import Token, UserRegister, UserResponse
from ..services.db_manager import get_db, has_table_columns

router = APIRouter(prefix="/auth", tags=["Authentication"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

# Expose for cross-module imports (used by chat router)
SECRET_KEY = settings.JWT_SECRET
ALGORITHM = settings.JWT_ALGORITHM

USER_REQUIRED_COLUMNS = ["id", "email", "full_name", "hashed_password", "is_active", "created_at"]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.JWT_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return pyjwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


async def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    """JWT token validation dependency. Returns user dict or raises 401."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = pyjwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
        return {"email": email}
    except pyjwt.PyJWTError:
        raise credentials_exception


@router.post("/register", response_model=dict)
async def register(user: UserRegister):
    """Register a new user. Persists to Supabase users table."""
    db = get_db()
    if not db:
        raise HTTPException(status_code=503, detail="Database not available")

    if not has_table_columns(db, "users", USER_REQUIRED_COLUMNS):
        raise HTTPException(status_code=503, detail="Database schema not ready: users table migration required")

    existing = db.table("users").select("id").eq("email", user.email).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed_password = hash_password(user.password)
    db.table("users").insert(
        {
            "email": user.email,
            "full_name": user.full_name,
            "hashed_password": hashed_password,
        }
    ).execute()

    return {"message": "User registered successfully", "email": user.email}


@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends()):
    """Authenticate user and return JWT token."""
    email = form_data.username.strip().lower()
    db = get_db()

    if db:
        if not has_table_columns(db, "users", USER_REQUIRED_COLUMNS):
            raise HTTPException(status_code=503, detail="Database schema not ready: users table migration required")

        result = db.table("users").select("*").eq("email", email).execute()
        if not result.data:
            raise HTTPException(status_code=401, detail="Invalid credentials")

        user = result.data[0]
        if not verify_password(form_data.password, user["hashed_password"]):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        access_token = create_access_token(data={"sub": user["email"]})
        return Token(access_token=access_token, user_email=user["email"])

    raise HTTPException(status_code=503, detail="Database not available")


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """Get current authenticated user profile."""
    db = get_db()
    if db:
        if not has_table_columns(db, "users", USER_REQUIRED_COLUMNS):
            raise HTTPException(status_code=503, detail="Database schema not ready: users table migration required")

        result = (
            db.table("users")
            .select("id, email, full_name, role, org_id, gitlab_username, avatar_url, is_active, created_at")
            .eq("email", current_user["email"])
            .execute()
        )
        if result.data:
            user = result.data[0]
            user["needs_onboarding"] = not user.get("org_id")
            return user

    raise HTTPException(status_code=503, detail="Database not available")
