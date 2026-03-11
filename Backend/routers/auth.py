from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext

from ..core.config import settings
from ..models.auth_schemas import Token, UserRegister, UserResponse
from ..services.db_manager import get_db, has_table_columns

router = APIRouter(prefix="/auth", tags=["Authentication"])

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

# Expose for cross-module imports (used by chat router)
SECRET_KEY = settings.JWT_SECRET
ALGORITHM = settings.JWT_ALGORITHM

USER_REQUIRED_COLUMNS = ["id", "email", "full_name", "hashed_password", "is_active", "created_at"]


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(minutes=settings.JWT_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


async def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    """JWT token validation dependency. Returns user dict or raises 401."""
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
        return {"email": email}
    except JWTError:
        raise credentials_exception


@router.post("/register", response_model=dict)
async def register(user: UserRegister):
    """Register a new user. Persists to Supabase users table."""
    db = get_db()
    if not db:
        return {"message": "User registered (demo mode)", "email": user.email}

    if not has_table_columns(db, "users", USER_REQUIRED_COLUMNS):
        raise HTTPException(status_code=503, detail="Database schema not ready: users table migration required")

    existing = db.table("users").select("id").eq("email", user.email).execute()
    if existing.data:
        raise HTTPException(status_code=400, detail="Email already registered")

    hashed_password = pwd_context.hash(user.password)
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
    db = get_db()

    if db:
        if not has_table_columns(db, "users", USER_REQUIRED_COLUMNS):
            raise HTTPException(status_code=503, detail="Database schema not ready: users table migration required")

        result = db.table("users").select("*").eq("email", form_data.username).execute()
        if not result.data:
            raise HTTPException(status_code=401, detail="Invalid credentials")

        user = result.data[0]
        if not pwd_context.verify(form_data.password, user["hashed_password"]):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        access_token = create_access_token(data={"sub": user["email"]})
        return Token(access_token=access_token, user_email=user["email"])

    access_token = create_access_token(data={"sub": form_data.username})
    return Token(access_token=access_token, user_email=form_data.username)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """Get current authenticated user profile."""
    db = get_db()
    if db:
        if not has_table_columns(db, "users", USER_REQUIRED_COLUMNS):
            raise HTTPException(status_code=503, detail="Database schema not ready: users table migration required")

        result = (
            db.table("users")
            .select("id, email, full_name, is_active, created_at")
            .eq("email", current_user["email"])
            .execute()
        )
        if result.data:
            return result.data[0]

    return UserResponse(
        id="demo",
        email=current_user["email"],
        full_name="Demo User",
        is_active=True,
    )
