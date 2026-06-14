import asyncio
import sys
sys.path.append(".")
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.security import hash_password
from app.core.config import settings

async def reset_passwords():
    print(f"Connecting to MongoDB at: {settings.mongodb_url}")
    client = AsyncIOMotorClient(settings.mongodb_url)
    db = client[settings.mongodb_db_name]
    
    hashed = hash_password("password123")
    
    result = await db["users"].update_many(
        {},
        {"$set": {"password_hash": hashed}}
    )
    print(f"Successfully updated {result.modified_count} users' passwords to 'password123'")
    
    # Print the list of users
    users = await db["users"].find().to_list(None)
    print("\nYou can now log in with the following users:")
    for u in users:
        print(f"- Email: {u.get('email')} | Role: {u.get('role')} | First Name: {u.get('first_name')}")
        
    client.close()

if __name__ == "__main__":
    asyncio.run(reset_passwords())
