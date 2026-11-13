-- Practice databases of the SQL Bootcamp (reference/sql-bootcamp), rebuilt from the tables printed in the course.
-- MyDatabase (beginner chapters): customers and orders, in the default schema.
-- SalesDB (from the set operators on): five tables in the schema Sales.
create table customers (id integer, first_name varchar, country varchar, score integer);
insert into customers values
  (1, 'Maria', 'Germany', 350), (2, 'John', 'USA', 900), (3, 'Georg', 'UK', 750), (4, 'Martin', 'Germany', 500), (5, 'Peter', 'USA', 0);

create table orders (order_id integer, customer_id integer, order_date date, sales integer);
insert into orders values
  (1001, 1, '2021-01-11', 35), (1002, 2, '2021-04-05', 15), (1003, 3, '2021-06-18', 20), (1004, 6, '2021-08-31', 10);

create schema if not exists Sales;

create table Sales.Customers (CustomerID integer, FirstName varchar, LastName varchar, Country varchar, Score integer);
insert into Sales.Customers values
  (1, 'Jossef', 'Goldberg', 'Germany', 350), (2, 'Kevin', 'Brown', 'USA', 900), (3, 'Mary', null, 'USA', 750),
  (4, 'Mark', 'Schwarz', 'Germany', 500), (5, 'Anna', 'Adams', 'USA', null);

create table Sales.Employees (EmployeeID integer, FirstName varchar, LastName varchar, Department varchar, BirthDate date, Gender varchar, Salary integer, ManagerID integer);
insert into Sales.Employees values
  (1, 'Frank', 'Lee', 'Marketing', '1988-12-05', 'M', 55000, null), (2, 'Kevin', 'Brown', 'Marketing', '1972-11-25', 'M', 65000, 1),
  (3, 'Mary', null, 'Sales', '1986-01-05', 'F', 75000, 1), (4, 'Michael', 'Ray', 'Sales', '1977-02-10', 'M', 90000, 2),
  (5, 'Carol', 'Baker', 'Sales', '1982-02-11', 'F', 55000, 3);

create table Sales.Products (ProductID integer, Product varchar, Category varchar, Price integer);
insert into Sales.Products values
  (101, 'Bottle', 'Accessories', 10), (102, 'Tire', 'Accessories', 15), (103, 'Socks', 'Clothing', 20), (104, 'Caps', 'Clothing', 25), (105, 'Gloves', 'Clothing', 30);

create table Sales.Orders (OrderID integer, ProductID integer, CustomerID integer, SalesPersonID integer, OrderDate date, ShipDate date,
  OrderStatus varchar, ShipAddress varchar, BillAddress varchar, Quantity integer, Sales integer, CreationTime timestamp);
insert into Sales.Orders values
  (1, 101, 2, 3, '2025-01-01', '2025-01-05', 'Delivered', '9833 Mt. Dias Blv.', '1226 Shoe St.', 1, 10, '2025-01-01 12:34:56'),
  (2, 102, 3, 3, '2025-01-05', '2025-01-10', 'Shipped', '250 Race Court', null, 1, 15, '2025-01-05 23:22:04'),
  (3, 101, 1, 5, '2025-01-10', '2025-01-25', 'Delivered', '8157 W. Book', '8157 W. Book', 2, 20, '2025-01-10 18:24:08'),
  (4, 105, 1, 3, '2025-01-20', '2025-01-25', 'Shipped', '5724 Victory Lane', '', 2, 60, '2025-01-20 05:50:33'),
  (5, 104, 2, 5, '2025-02-01', '2025-02-05', 'Delivered', null, null, 1, 25, '2025-02-01 14:02:41'),
  (6, 104, 3, 5, '2025-02-05', '2025-02-10', 'Delivered', '1792 Belmont Rd.', null, 2, 50, '2025-02-06 15:34:57'),
  (7, 102, 1, 1, '2025-02-15', '2025-02-27', 'Delivered', '136 Balboa Court', '', 2, 30, '2025-02-16 06:22:01'),
  (8, 101, 4, 3, '2025-02-18', '2025-02-27', 'Shipped', '2947 Vine Lane', '4311 Clay Rd', 3, 90, '2025-02-18 10:45:22'),
  (9, 101, 2, 3, '2025-03-10', '2025-03-15', 'Shipped', '3768 Door Way', '', 2, 20, '2025-03-10 12:59:04'),
  (10, 102, 3, 5, '2025-03-15', '2025-03-20', 'Shipped', null, null, 0, 60, '2025-03-16 23:25:15');

create table Sales.OrdersArchive (OrderID integer, ProductID integer, CustomerID integer, SalesPersonID integer, OrderDate date, ShipDate date,
  OrderStatus varchar, ShipAddress varchar, BillAddress varchar, Quantity integer, Sales integer, CreationTime timestamp);
insert into Sales.OrdersArchive values
  (1, 101, 2, 3, '2024-04-01', '2024-04-05', 'Shipped', '123 Main St', '456 Billing St', 1, 10, '2024-04-01 12:34:56'),
  (2, 102, 3, 3, '2024-04-05', '2024-04-10', 'Shipped', '456 Elm St', '789 Billing St', 1, 15, '2024-04-05 23:22:04'),
  (3, 101, 1, 4, '2024-04-10', '2024-04-25', 'Shipped', '789 Maple St', '789 Maple St', 2, 20, '2024-04-10 18:24:08'),
  (4, 105, 1, 3, '2024-04-20', '2024-04-25', 'Shipped', '987 Victory Lane', '', 2, 60, '2024-04-20 05:50:33'),
  (4, 105, 1, 3, '2024-04-20', '2024-04-25', 'Delivered', '987 Victory Lane', '', 2, 60, '2024-04-20 14:50:33'),
  (5, 104, 2, 5, '2024-05-01', '2024-05-05', 'Shipped', '345 Oak St', '678 Pine St', 1, 25, '2024-05-01 14:02:41'),
  (6, 104, 3, 5, '2024-05-05', '2024-05-10', 'Delivered', '543 Belmont Rd.', null, 2, 50, '2024-05-06 15:34:57'),
  (6, 104, 3, 5, '2024-05-05', '2024-05-10', 'Delivered', '543 Belmont Rd.', '3768 Door Way', 2, 50, '2024-05-07 13:22:05'),
  (6, 101, 3, 5, '2024-05-05', '2024-05-10', 'Delivered', '543 Belmont Rd.', '3768 Door Way', 2, 50, '2024-05-12 20:36:55'),
  (7, 102, 3, 5, '2024-06-15', '2024-06-20', 'Shipped', '111 Main St', '222 Billing St', 0, 60, '2024-06-16 23:25:15');
