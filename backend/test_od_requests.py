import asyncio
import sys
from app.core.config import settings
from motor.motor_asyncio import AsyncIOMotorClient
from app.api.routes.advisors import view_od_requests

async def run_test():
    client = AsyncIOMotorClient(settings.mongodb_url)
    db = client[settings.mongodb_db_name]
    
    current_user = {
        "id": "mock_id",
        "role": "advisor",
        "assigned_department": "Computer Science",
        "assigned_batch": "2026",
        "assigned_section": "A"
    }
    
    try:
        res = await view_od_requests(current_user=current_user, db=db)
        print("Success:")
        print(res)
    except Exception as e:
        print("Error:", repr(e))
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    asyncio.run(run_test())
