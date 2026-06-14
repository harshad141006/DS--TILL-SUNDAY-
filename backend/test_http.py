import asyncio
import httpx
import sys

async def run():
    # First get a valid token for the advisor
    from app.core.config import settings
    from motor.motor_asyncio import AsyncIOMotorClient
    from app.core.security import create_access_token
    
    client = AsyncIOMotorClient(settings.mongodb_url)
    db = client[settings.mongodb_db_name]
    user = await db["users"].find_one({"role": "advisor"})
    if not user:
        print("No advisor found!")
        return
        
    token = create_access_token({"sub": str(user["_id"]), "email": user["email"]})
    
    async with httpx.AsyncClient() as http_client:
        headers = {"Authorization": f"Bearer {token}"}
        res = await http_client.get("http://localhost:8000/api/v1/advisors/od-requests", headers=headers)
        print("Status Code:", res.status_code)
        print("Response JSON:", res.json())

if __name__ == "__main__":
    asyncio.run(run())
