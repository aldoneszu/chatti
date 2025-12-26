import { initializeApp } from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js';
import { 
    getAuth, 
    createUserWithEmailAndPassword, 
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import { 
    getFirestore,
    doc,
    setDoc,
    getDoc,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js';

import { firebaseConfig } from './firebase-config.js';

// تهيئة Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// توليد مفتاح دردشة فريد
function generateChatKey() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 20; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}

// عرض رسالة حالة
function showStatusMessage(message, type = 'error') {
    const statusEl = document.getElementById('statusMessage');
    if (statusEl) {
        statusEl.textContent = message;
        statusEl.className = 'status-message ' + type;
        setTimeout(() => {
            statusEl.className = 'status-message';
        }, 5000);
    }
}

// إدارة النماذج
document.addEventListener('DOMContentLoaded', function() {
    const loginTab = document.getElementById('loginTab');
    const registerTab = document.getElementById('registerTab');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    
    if (loginTab && registerTab) {
        loginTab.addEventListener('click', () => {
            loginTab.classList.add('active');
            registerTab.classList.remove('active');
            loginForm.classList.add('active');
            registerForm.classList.remove('active');
        });
        
        registerTab.addEventListener('click', () => {
            registerTab.classList.add('active');
            loginTab.classList.remove('active');
            registerForm.classList.add('active');
            loginForm.classList.remove('active');
        });
    }
    
    // إظهار/إخفاء كلمة المرور
    const toggleLoginBtn = document.getElementById('toggleLoginPassword');
    const toggleRegisterBtn = document.getElementById('toggleRegisterPassword');
    
    if (toggleLoginBtn) {
        toggleLoginBtn.addEventListener('click', function() {
            const passwordInput = document.getElementById('loginPassword');
            const icon = this.querySelector('i');
            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
            } else {
                passwordInput.type = 'password';
                icon.classList.remove('fa-eye-slash');
                icon.classList.add('fa-eye');
            }
        });
    }
    
    if (toggleRegisterBtn) {
        toggleRegisterBtn.addEventListener('click', function() {
            const passwordInput = document.getElementById('registerPassword');
            const icon = this.querySelector('i');
            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                icon.classList.remove('fa-eye');
                icon.classList.add('fa-eye-slash');
            } else {
                passwordInput.type = 'password';
                icon.classList.remove('fa-eye-slash');
                icon.classList.add('fa-eye');
            }
        });
    }
    
    // تسجيل الدخول
    const loginFormEl = document.getElementById('loginForm');
    if (loginFormEl) {
        loginFormEl.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const email = document.getElementById('loginEmail').value;
            const password = document.getElementById('loginPassword').value;
            
            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;
                
                // التحقق من حالة المستخدم
                const userDoc = await getDoc(doc(db, 'users', user.uid));
                if (userDoc.exists()) {
                    const userData = userDoc.data();
                    
                    if (userData.banned) {
                        await signOut(auth);
                        showStatusMessage('تم حظر حسابك. يرجى التواصل مع المسؤول.', 'error');
                        return;
                    }
                    
                    // توجيه إلى صفحة الدردشة
                    window.location.href = 'chat.html';
                }
            } catch (error) {
                console.error('خطأ في تسجيل الدخول:', error);
                showStatusMessage('خطأ في تسجيل الدخول: ' + error.message, 'error');
            }
        });
    }
    
    // إنشاء حساب جديد
    const registerFormEl = document.getElementById('registerForm');
    if (registerFormEl) {
        registerFormEl.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const email = document.getElementById('registerEmail').value;
            const password = document.getElementById('registerPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;
            
            if (password !== confirmPassword) {
                showStatusMessage('كلمات المرور غير متطابقة', 'error');
                return;
            }
            
            try {
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;
                
                // إنشاء بيانات المستخدم في Firestore
                const chatKey = generateChatKey();
                await setDoc(doc(db, 'users', user.uid), {
                    email: email,
                    role: 'user',
                    banned: false,
                    chatKey: chatKey,
                    createdAt: serverTimestamp(),
                    lastSeen: serverTimestamp()
                });
                
                showStatusMessage('تم إنشاء الحساب بنجاح! يتم الآن تسجيل الدخول...', 'success');
                
                // تسجيل الدخول تلقائياً
                setTimeout(() => {
                    window.location.href = 'chat.html';
                }, 2000);
                
            } catch (error) {
                console.error('خطأ في إنشاء الحساب:', error);
                showStatusMessage('خطأ في إنشاء الحساب: ' + error.message, 'error');
            }
        });
    }
    
    // مراقبة حالة المصادقة
    onAuthStateChanged(auth, (user) => {
        if (user && window.location.pathname.includes('index.html')) {
            // إذا كان المستخدم مسجل دخولاً بالفعل، توجيه إلى الدردشة
            window.location.href = 'chat.html';
        }
    });
});

// تصدير الدوال اللازمة
export { auth, db, generateChatKey, showStatusMessage };