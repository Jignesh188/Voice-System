import certifi
from beanie import init_beanie
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings
from app.core.logging import logger
from app.db.schemas import ALL_DOCUMENTS

_client: AsyncIOMotorClient | None = None


async def init_db(
    uri: str | None = None,
    db_name: str | None = None,
    client: AsyncIOMotorClient | None = None,
) -> AsyncIOMotorClient:
    """Initialize Motor client and Beanie ODM with all schema-first document models."""
    global _client
    if client is not None:
        _client = client
    else:
        mongo_uri = uri or settings.MONGODB_URI
        client_kwargs: dict = {"serverSelectionTimeoutMS": 5000}
        if mongo_uri.startswith("mongodb+srv://") or "tls=true" in mongo_uri.lower():
            client_kwargs["tlsCAFile"] = certifi.where()
        _client = AsyncIOMotorClient(mongo_uri, **client_kwargs)
    database = _client[db_name or settings.MONGODB_DB_NAME]
    await init_beanie(database=database, document_models=ALL_DOCUMENTS)
    logger.info("MongoDB connected & Beanie initialized (db=%s)", db_name or settings.MONGODB_DB_NAME)
    return _client


async def close_db() -> None:
    global _client
    if _client is not None:
        _client.close()
        _client = None
        logger.info("MongoDB connection closed")
