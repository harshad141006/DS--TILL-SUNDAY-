import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import httpx

async def test_wifi():
    client = AsyncIOMotorClient("mongodb://localhost:27017")
    db = client["smart_attendance_db"]
    
    advisor = await db.users.find_one({"role": "advisor"})
    if not advisor:
        print("No advisor found!")
        return
        
    print(f"Advisor found: {advisor['email']} with role {advisor.get('role')}")
    
    from app.services.auth.auth_service import AuthService
    auth_service = AuthService(db)
    tokens = auth_service.create_tokens(str(advisor["_id"]), advisor["email"])
    token = tokens["access_token"]
        
    print(f"Token acquired. Making request to Port 8000...")
    
    async with httpx.AsyncClient() as http_client:
        try:
            response2 = await http_client.get("http://localhost:8000/api/v1/attendance/wifi-config", headers={
                "Authorization": f"Bearer {token}"
            })
            print(f"Port 8000 Status Code: {response2.status_code}")
            print(f"Port 8000 Response: {response2.text}")
        except Exception as e:
            print("Port 8000 failed with Exception:", type(e), e)
            
        try:
            response3 = await http_client.get("http://localhost:5173/api/v1/attendance/wifi-config", headers={
                "Authorization": f"Bearer {token}"
            })
            print(f"Port 5173 Status Code: {response3.status_code}")
            print(f"Port 5173 Response: {response3.text}")
        except Exception as e:
            print("Port 5173 failed:", e)

if __name__ == "__main__":
    import sys
    sys.path.append(".")
    asyncio.run(test_wifi())
