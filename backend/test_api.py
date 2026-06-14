import asyncio
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import create_access_token

def test_od_endpoint():
    # First, let's just make a token for an advisor
    # We need the user_id of the advisor.
    import motor.motor_asyncio
    from app.core.config import settings
    
    async def get_advisor():
        client = motor.motor_asyncio.AsyncIOMotorClient(settings.mongodb_url)
        db = client[settings.mongodb_db_name]
        user = await db["users"].find_one({"role": "advisor"})
        return user
        
    user = asyncio.run(get_advisor())
    if not user:
        print("No advisor found!")
        return
        
    token = create_access_token({"sub": str(user["_id"]), "email": user["email"]})
    
    client = TestClient(app)
    headers = {"Authorization": f"Bearer {token}"}
    
    response = client.get("/api/v1/advisors/od-requests", headers=headers)
    print("Status Code:", response.status_code)
    print("Response JSON:", response.json())

if __name__ == "__main__":
    test_od_endpoint()
