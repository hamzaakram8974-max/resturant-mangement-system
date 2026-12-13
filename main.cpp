
#include <iostream>
#include <fstream>
#include <vector>
#include <string>
#include <sstream>
#include <limits>
using namespace std;

// ================= COMMON FUNCTIONS =================

// Integer input
int input(string msg) {
    int n;
    cout << msg;
    if (!(cin >> n)) {
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return -1;
    }
    return n;
}

// String input
string text(string msg) {
    string s;
    cout << msg;
    getline(cin >> ws, s);
    return s;
}

// Double input
double decimalInput(string msg) {
    double n;
    cout << msg;
    if (!(cin >> n)) {
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        return -1;
    }
    return n;
}

// ================= OOP FOUNDATION =================

// Base class: stores common person information
class Person {
protected:
    int id;
    string name, phone;

public:
    Person(int i, string n, string p)
        : id(i), name(n), phone(p) {}

    virtual void display() {
        cout << id << " | " << name << " | " << phone << endl;
    }

    int getId() { return id; }
    string getName() { return name; }
};

// User inherits Person
class User : public Person {
protected:
    string username, password;

public:
    User(int i, string n, string p, string u, string pass)
        : Person(i, n, p), username(u), password(pass) {}

    bool login(string u, string p) {
        return username == u && password == p;
    }
};

// Admin inherits User
class Admin : public User {
public:
    Admin() : User(1, "Administrator", "-", "admin", "admin123") {}
};

// Customer inherits Person
class Customer : public Person {
public:
    Customer(int i, string n, string p) : Person(i, n, p) {}
};

// ================= MODULE 1: MENU MANAGEMENT =================

// Base class for stock
class Stock {
protected:
    int quantity;

public:
    Stock(int q = 0) : quantity(q) {}

    int getStock() { return quantity; }

    void addStock(int q) {
        if (q > 0) quantity += q;
    }

    void setStock(int q) {
        if (q >= 0) quantity = q;
    }

    bool deduct(int q) {
        if (q <= 0 || quantity < q) return false;
        quantity -= q;
        return true;
    }
};

// Food inherits Stock
class Food : public Stock {
public:
    int id;
    string name, category;
    double price;

    Food(int i, string n, string c, double p, int q)
        : Stock(q), id(i), name(n), category(c), price(p) {}

    void display() {
        cout << id << " | " << name << " | " << category
             << " | Rs." << price << " | Stock: " << quantity << endl;
    }
};

// Handles food records
class MenuManager {
public:
    vector<Food> foods;
    int nextId = 1;

    MenuManager() {
        load();
    }

    // Find food using ID
    Food* find(int id) {
        for (auto &f : foods)
            if (f.id == id) return &f;

        return nullptr;
    }

    // Save food records
    void save() {
        ofstream file("menu.txt");

        for (auto &f : foods)
            file << f.id << "|" << f.name << "|" << f.category
                 << "|" << f.price << "|" << f.getStock() << endl;
    }

    // Load food records
    void load() {
        ifstream file("menu.txt");
        string line;

        while (getline(file, line)) {
            stringstream ss(line);
            string id, name, category, price, stock;

            getline(ss, id, '|');
            getline(ss, name, '|');
            getline(ss, category, '|');
            getline(ss, price, '|');
            getline(ss, stock);

            if (id.empty() || price.empty() || stock.empty())
                continue;

            try {
                int i = stoi(id);
                foods.emplace_back(i, name, category,
                                   stod(price), stoi(stock));

                if (i >= nextId) nextId = i + 1;
            }
            catch (...) {
                continue;
            }
        }
    }

    // Add new food
    void add() {
        string n = text("Food name: ");
        string c = text("Category: ");
        double p = decimalInput("Price: ");
        int q = input("Stock: ");

        if (p < 0 || q < 0) {
            cout << "Invalid price or stock.\n";
            return;
        }

        foods.emplace_back(nextId++, n, c, p, q);
        save();

        cout << "Food added successfully.\n";
    }

    // Display all food
    void view() {
        cout << "\nID | Name | Category | Price | Stock\n";

        for (auto &f : foods)
            f.display();

        if (foods.empty())
            cout << "Menu is empty.\n";
    }

    // Update food
    void update() {
        int id = input("Enter food ID: ");
        Food *f = find(id);

        if (!f) {
            cout << "Food not found.\n";
            return;
        }

        string n = text("New name: ");
        double p = decimalInput("New price: ");

        if (p < 0) {
            cout << "Invalid price.\n";
            return;
        }

        f->name = n;
        f->price = p;

        save();
        cout << "Food updated.\n";
    }

    // Delete food
    void remove() {
        int id = input("Enter food ID: ");

        for (auto it = foods.begin(); it != foods.end(); it++) {
            if (it->id == id) {
                foods.erase(it);
                save();

                cout << "Food deleted.\n";
                return;
            }
        }

        cout << "Food not found.\n";
    }

    // Menu options
    void menu() {
        int ch;

        do {
            cout << "\n--- MODULE 1: MENU MANAGEMENT ---\n";
            cout << "1.Add  2.View  3.Update  4.Delete  0.Back\n";

            ch = input("Choice: ");

            switch (ch) {
                case 1: add(); break;
                case 2: view(); break;
                case 3: update(); break;
                case 4: remove(); break;
                case 0: break;
                default: cout << "Invalid choice.\n";
            }

        } while (ch != 0);
    }
};

// ================= MODULE 5: CUSTOMER & TABLE =================

// Handles customers and tables
class CustomerManager {
public:
    vector<Customer> customers;
    vector<int> tables;
    int nextId = 1;

    CustomerManager() {
        load();
    }

    // Save customers and tables
    void save() {
        ofstream c("customers.txt");

        for (auto &x : customers)
            c << x.getId() << "|" << x.getName()
              << "|" << "-" << endl;

        ofstream t("tables.txt");

        for (int x : tables)
            t << x << endl;
    }

    // Load customers and tables
    void load() {
        ifstream c("customers.txt");
        string line;

        while (getline(c, line)) {
            stringstream ss(line);
            string id, name, phone;

            getline(ss, id, '|');
            getline(ss, name, '|');
            getline(ss, phone);

            try {
                if (id.empty()) continue;

                int i = stoi(id);
                if (phone.empty()) phone = "-";

                customers.emplace_back(i, name, phone);

                if (i >= nextId) nextId = i + 1;
            }
            catch (...) {
                continue;
            }
        }

        ifstream t("tables.txt");
        int x;

        while (t >> x)
            tables.push_back(x);
    }

    // Check customer ID
    bool exists(int id) {
        for (auto &c : customers)
            if (c.getId() == id) return true;

        return false;
    }

    // Register customer
    void addCustomer() {
        string n = text("Customer name: ");
        string p = text("Phone: ");

        customers.emplace_back(nextId++, n, p);

        save();
        cout << "Customer registered.\n";
    }

    // Display customers
    void viewCustomers() {
        for (auto &c : customers)
            c.display();

        if (customers.empty())
            cout << "No customers.\n";
    }

    // Add restaurant table
    void addTable() {
        int capacity = input("Enter table capacity: ");

        if (capacity <= 0) {
            cout << "Invalid capacity.\n";
            return;
        }

        tables.push_back(capacity);
        save();

        cout << "Table added. Table ID: " << tables.size() << endl;
    }

    // Display tables
    void viewTables() {
        for (int i = 0; i < (int)tables.size(); i++)
            cout << "Table " << i + 1
                 << " | Capacity: " << tables[i] << endl;

        if (tables.empty())
            cout << "No tables available.\n";
    }

    // Customer and table menu
    void menu() {
        int ch;

        do {
            cout << "\n--- MODULE 5: CUSTOMER & TABLE ---\n";
            cout << "1.Add Customer  2.View Customers\n";
            cout << "3.Add Table  4.View Tables  0.Back\n";

            ch = input("Choice: ");

            switch (ch) {
                case 1: addCustomer(); break;
                case 2: viewCustomers(); break;
                case 3: addTable(); break;
                case 4: viewTables(); break;
                case 0: break;
                default: cout << "Invalid choice.\n";
            }

        } while (ch != 0);
    }
};

// ================= MODULE 2: ORDER MANAGEMENT =================

// Structure for storing order information
struct Order {
    int id, customerId, foodId, quantity;
    double total;
    string status;
};

// Handles restaurant orders
class OrderManager {
public:
    vector<Order> orders;
    int nextId = 1;

    OrderManager() {
        load();
    }

    // Save orders
    void save() {
        ofstream file("orders.txt");

        for (auto &o : orders)
            file << o.id << "|" << o.customerId << "|"
                 << o.foodId << "|" << o.quantity << "|"
                 << o.total << "|" << o.status << endl;
    }

    // Load orders
    void load() {
        ifstream file("orders.txt");
        string line;

        while (getline(file, line)) {
            stringstream ss(line);
            string id, cid, fid, q, total, status;

            getline(ss, id, '|');
            getline(ss, cid, '|');
            getline(ss, fid, '|');
            getline(ss, q, '|');
            getline(ss, total, '|');
            getline(ss, status);

            try {
                if (id.empty()) continue;

                Order o = {
                    stoi(id), stoi(cid), stoi(fid),
                    stoi(q), stod(total), status
                };

                orders.push_back(o);

                if (o.id >= nextId)
                    nextId = o.id + 1;
            }
            catch (...) {
                continue;
            }
        }
    }

    // Create new order
    void create(MenuManager &menu, CustomerManager &customers) {
        customers.viewCustomers();

        int cid = input("Customer ID: ");

        if (!customers.exists(cid)) {
            cout << "Customer not found.\n";
            return;
        }

        menu.view();

        int fid = input("Food ID: ");
        Food *f = menu.find(fid);

        if (!f) {
            cout << "Food not found.\n";
            return;
        }

        int q = input("Quantity: ");

        if (!f->deduct(q)) {
            cout << "Insufficient stock or invalid quantity.\n";
            return;
        }

        double total = f->price * q;

        orders.push_back({
            nextId++, cid, fid, q, total, "Pending"
        });

        menu.save();
        save();

        cout << "Order created. Order ID: " << nextId - 1
             << "\nTotal: Rs." << total << endl;
    }

    // Display all orders
    void view() {
        for (auto &o : orders)
            cout << "Order: " << o.id
                 << " | Customer: " << o.customerId
                 << " | Food: " << o.foodId
                 << " | Quantity: " << o.quantity
                 << " | Total: Rs." << o.total
                 << " | Status: " << o.status << endl;

        if (orders.empty())
            cout << "No orders available.\n";
    }

    // Update order status
    void updateStatus() {
        int id = input("Order ID: ");

        for (auto &o : orders) {
            if (o.id == id) {
                cout << "1.Pending  2.Preparing\n";
                cout << "3.Completed  4.Cancelled\n";

                int ch = input("New status: ");

                if (ch < 1 || ch > 4) {
                    cout << "Invalid status.\n";
                    return;
                }

                if (ch == 1) o.status = "Pending";
                if (ch == 2) o.status = "Preparing";
                if (ch == 3) o.status = "Completed";
                if (ch == 4) o.status = "Cancelled";

                save();
                cout << "Status updated.\n";
                return;
            }
        }

        cout << "Order not found.\n";
    }

    // Order management menu
    void menu(MenuManager &m, CustomerManager &c) {
        int ch;

        do {
            cout << "\n--- MODULE 2: ORDER MANAGEMENT ---\n";
            cout << "1.Create Order  2.View Orders\n";
            cout << "3.Update Status  0.Back\n";

            ch = input("Choice: ");

            switch (ch) {
                case 1: create(m, c); break;
                case 2: view(); break;
                case 3: updateStatus(); break;
                case 0: break;
                default: cout << "Invalid choice.\n";
            }

        } while (ch != 0);
    }
};

// ================= MODULE 4: BILLING & PAYMENT =================

// Abstract base class for payment
class Payment {
protected:
    double amount;

public:
    Payment(double a) : amount(a) {}

    virtual bool pay(double received) = 0;
    virtual string method() = 0;

    virtual ~Payment() {}
};

// Cash payment inherits Payment
class CashPayment : public Payment {
public:
    CashPayment(double a) : Payment(a) {}

    bool pay(double received) override {
        return received >= amount;
    }

    string method() override {
        return "Cash";
    }
};

// Card payment inherits Payment
class CardPayment : public Payment {
public:
    CardPayment(double a) : Payment(a) {}

    bool pay(double received) override {
        return received >= amount;
    }

    string method() override {
        return "Card";
    }
};

// Generates bills and processes payments
class BillingManager {
public:

    void generate(OrderManager &orders) {
        orders.view();

        int id = input("Enter Order ID: ");

        for (auto &o : orders.orders) {
            if (o.id == id) {

                if (o.status == "Cancelled") {
                    cout << "Cancelled order cannot be billed.\n";
                    return;
                }

                double discount = decimalInput("Discount percentage: ");
                double tax = decimalInput("Tax percentage: ");

                if (discount < 0 || discount > 100 || tax < 0) {
                    cout << "Invalid percentage.\n";
                    return;
                }

                double total = o.total - (o.total * discount / 100);
                total += total * tax / 100;

                cout << "Payable amount: Rs." << total << endl;

                int ch = input("1.Cash  2.Card: ");

                Payment *p = nullptr;

                if (ch == 1)
                    p = new CashPayment(total);

                else if (ch == 2)
                    p = new CardPayment(total);

                else {
                    cout << "Invalid method.\n";
                    return;
                }

                double received = decimalInput("Amount received/authorized: ");

                if (received < 0) {
                    cout << "Invalid amount.\n";
                    delete p;
                    return;
                }

                if (p->pay(received)) {
                    cout << "\nPayment successful!\n";
                    cout << "Payment Method: " << p->method()
                         << "\nTotal: Rs." << total << endl;
                }
                else {
                    cout << "Payment unsuccessful.\n";
                }

                delete p;
                return;
            }
        }

        cout << "Order not found.\n";
    }

    // Billing menu
    void menu(OrderManager &orders) {
        int ch;

        do {
            cout << "\n--- MODULE 4: BILLING & PAYMENT ---\n";
            cout << "1.Generate Bill  0.Back\n";

            ch = input("Choice: ");

            if (ch == 1)
                generate(orders);

        } while (ch != 0);
    }
};

// ================= MODULE 3: INVENTORY MANAGEMENT =================

// Handles stock operations
void inventory(MenuManager &menu) {
    int ch;

    do {
        cout << "\n--- MODULE 3: INVENTORY & STOCK ---\n";
        cout << "1.View Stock  2.Add Stock\n";
        cout << "3.Set Stock  4.Low Stock Report  0.Back\n";

        ch = input("Choice: ");

        if (ch == 1)
            menu.view();

        else if (ch == 2 || ch == 3) {
            int id = input("Food ID: ");
            Food *f = menu.find(id);

            if (!f) {
                cout << "Food not found.\n";
                continue;
            }

            int q = input("Quantity: ");

            if (q < 0 || (ch == 2 && q == 0)) {
                cout << "Invalid quantity.\n";
                continue;
            }

            if (ch == 2)
                f->addStock(q);

            else
                f->setStock(q);

            menu.save();
            cout << "Stock updated.\n";
        }

        else if (ch == 4) {
            cout << "\n--- LOW STOCK REPORT ---\n";

            bool found = false;

            for (auto &f : menu.foods) {
                if (f.getStock() <= 5) {
                    f.display();
                    found = true;
                }
            }

            if (!found)
                cout << "No low stock items.\n";
        }

        else if (ch != 0)
            cout << "Invalid choice.\n";

    } while (ch != 0);
}

// ================= MODULE 6: ADMIN & REPORTS =================

// Generates system reports
class AdminManager {
public:

    void reports(MenuManager &m, OrderManager &o) {
        int ch;

        do {
            cout << "\n--- MODULE 6: ADMIN & REPORTS ---\n";
            cout << "1.Dashboard  2.Sales Report\n";
            cout << "3.Order Report  4.Inventory Report  0.Back\n";

            ch = input("Choice: ");

            if (ch == 1) {
                cout << "Total Menu Items: " << m.foods.size()
                     << "\nTotal Orders: " << o.orders.size() << endl;
            }

            else if (ch == 2) {
                double sales = 0;

                for (auto &x : o.orders)
                    if (x.status != "Cancelled")
                        sales += x.total;

                cout << "Total Order Value: Rs." << sales << endl;
            }

            else if (ch == 3)
                o.view();

            else if (ch == 4)
                m.view();

            else if (ch != 0)
                cout << "Invalid choice.\n";

        } while (ch != 0);
    }
};

// ================= MAIN APPLICATION =================

int main() {

    // Create objects of all managers
    MenuManager menu;
    CustomerManager customers;
    OrderManager orders;
    BillingManager billing;
    AdminManager admin;
    Admin login;

    cout << "====================================\n";
    cout << "     RESTAURANT MANAGEMENT SYSTEM\n";
    cout << "====================================\n";

    // Admin login
    string user = text("Username: ");
    string pass = text("Password: ");

    if (!login.login(user, pass)) {
        cout << "Login failed!\n";
        return 0;
    }

    cout << "\nLogin successful!\n";

    int choice;

    // Main menu
    do {
        cout << "\n========== MAIN MENU ==========\n";
        cout << "1.Menu Management\n";
        cout << "2.Order Management\n";
        cout << "3.Inventory & Stock Management\n";
        cout << "4.Billing & Payment Management\n";
        cout << "5.Customer & Table Management\n";
        cout << "6.Admin & Reports Management\n";
        cout << "0.Exit\n";

        choice = input("Select Module: ");

        switch (choice) {

            case 1:
                menu.menu();
                break;

            case 2:
                orders.menu(menu, customers);
                break;

            case 3:
                inventory(menu);
                break;

            case 4:
                billing.menu(orders);
                break;

            case 5:
                customers.menu();
                break;

            case 6:
                admin.reports(menu, orders);
                break;

            case 0:
                menu.save();
                customers.save();
                orders.save();

                cout << "Thank you for using the system!\n";
                break;

            default:
                cout << "Invalid choice.\n";
        }

    } while (choice != 0);

    return 0;
}
