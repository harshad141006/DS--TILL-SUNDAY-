import asyncio
import json
from motor.motor_asyncio import AsyncIOMotorClient
import sys
sys.path.insert(0, '.')
from app.core.security import create_access_token, verify_token

async def test():
    client = AsyncIOMotorClient('mongodb://localhost:27017')
    db = client['smart_attendance_db']
    
    # Get a student user
    user = await db['users'].find_one({'role': 'student'})
    if not user:
        print('No student found!')
        return
    
    user_id = str(user['_id'])
    print(f'Testing with user: {user["email"]}, role: {repr(user["role"])}')
    
    # Create token
    token = create_access_token({'sub': user_id, 'email': user['email']})
    print(f'Token created: {token[:30]}...')
    
    # Verify token
    payload = verify_token(token)
    print(f'Token payload: {payload}')
    
    # Simulate what get_current_user returns
    from app.services.auth.auth_service import AuthService
    auth_service = AuthService(db)
    current_user = await auth_service.get_user(user_id)
    print(f'current_user role: {repr(current_user.get("role"))}')
    
    # Simulate what the route checks
    role = str(current_user.get("role", "")).lower()
    print(f'Role after str+lower: {repr(role)}')
    allowed = ["admin", "faculty", "advisor", "hod", "student"]
    print(f'Allowed roles: {allowed}')
    print(f'Role in allowed: {role in allowed}')
    
    client.close()

asyncio.run(test())
