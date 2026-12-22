"""Load fictional demo data: staff accounts, vehicles (with generated images), customers,
enquiries, test-drive requests and sales. Safe to run repeatedly with --reset.

    python manage.py seed_demo            # only seeds an empty database
    python manage.py seed_demo --reset    # wipes business data first
"""
import io
import random
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from accounts.models import Role, User
from crm.models import ContactMethod, Customer, Enquiry, EnquiryStatus, TestDriveRequest, TestDriveStatus
from inventory.models import FuelType, Transmission, Vehicle, VehicleImage, VehicleStatus
from sales.models import Sale

VEHICLES = [
    # make, model, year, price, mileage, fuel, transmission, colour, hex
    ("Toyota", "Corolla", 2022, "18500", 24000, FuelType.PETROL, Transmission.AUTOMATIC, "White", "#e8e8e8"),
    ("Toyota", "RAV4 Hybrid", 2023, "32900", 12000, FuelType.HYBRID, Transmission.AUTOMATIC, "Silver", "#b8bcc2"),
    ("Hyundai", "Elantra", 2021, "15900", 41000, FuelType.PETROL, Transmission.AUTOMATIC, "Blue", "#2f5fae"),
    ("Hyundai", "Tucson", 2023, "28750", 9000, FuelType.DIESEL, Transmission.AUTOMATIC, "Grey", "#5d6470"),
    ("Kia", "Sportage", 2022, "26400", 22000, FuelType.PETROL, Transmission.AUTOMATIC, "Red", "#b3262e"),
    ("Kia", "Picanto", 2020, "8900", 56000, FuelType.PETROL, Transmission.MANUAL, "Yellow", "#e2b528"),
    ("Nissan", "Sunny", 2019, "9800", 78000, FuelType.PETROL, Transmission.MANUAL, "Black", "#1f2124"),
    ("Nissan", "Leaf", 2022, "21900", 18000, FuelType.ELECTRIC, Transmission.AUTOMATIC, "White", "#f0f0f0"),
    ("Volkswagen", "Golf", 2021, "19900", 35000, FuelType.PETROL, Transmission.MANUAL, "Blue", "#244a8f"),
    ("Volkswagen", "Tiguan", 2022, "29900", 27000, FuelType.DIESEL, Transmission.AUTOMATIC, "Black", "#16181b"),
    ("BMW", "320i", 2021, "34500", 30000, FuelType.PETROL, Transmission.AUTOMATIC, "White", "#ececec"),
    ("BMW", "X5 xDrive45e", 2023, "68900", 8000, FuelType.HYBRID, Transmission.AUTOMATIC, "Grey", "#4d535c"),
    ("Mercedes-Benz", "C200", 2022, "45900", 16000, FuelType.PETROL, Transmission.AUTOMATIC, "Silver", "#c3c7cc"),
    ("Mercedes-Benz", "EQA 250", 2023, "52900", 6000, FuelType.ELECTRIC, Transmission.AUTOMATIC, "Blue", "#203a6b"),
    ("Tesla", "Model 3", 2022, "38900", 21000, FuelType.ELECTRIC, Transmission.AUTOMATIC, "Red", "#a0151d"),
    ("Honda", "Civic", 2020, "16900", 48000, FuelType.PETROL, Transmission.MANUAL, "Grey", "#6b7078"),
    ("Honda", "CR-V", 2021, "25900", 33000, FuelType.HYBRID, Transmission.AUTOMATIC, "Green", "#2f5a45"),
    ("Ford", "Focus", 2019, "11900", 69000, FuelType.DIESEL, Transmission.MANUAL, "Orange", "#cf6a1d"),
    ("Mazda", "CX-5", 2022, "27500", 19000, FuelType.PETROL, Transmission.AUTOMATIC, "Red", "#8e1b22"),
    ("Peugeot", "3008", 2021, "22900", 37000, FuelType.DIESEL, Transmission.AUTOMATIC, "Grey", "#575d66"),
]

DESCRIPTIONS = [
    "One owner, full service history and recently inspected. Clean interior and excellent condition throughout.",
    "Well maintained with low running costs. Includes reversing camera, cruise control and smartphone integration.",
    "Comfortable family vehicle with spacious boot, climate control and modern safety assistance features.",
    "Smooth drive, economical and reliable. Two keys, new tyres and a fresh service before handover.",
]

CUSTOMERS = [
    ("Ahmed Hassan", "ahmed.hassan@example.com", "+20 100 111 2233", ContactMethod.PHONE),
    ("Mona Adel", "mona.adel@example.com", "+20 101 222 3344", ContactMethod.EMAIL),
    ("Omar Khaled", "", "+20 102 333 4455", ContactMethod.WHATSAPP),
    ("Sara Mahmoud", "sara.m@example.com", "+20 106 444 5566", ContactMethod.EMAIL),
    ("Youssef Ali", "youssef.ali@example.com", "+20 109 555 6677", ContactMethod.PHONE),
    ("Nour Ibrahim", "nour.i@example.com", "", ContactMethod.EMAIL),
    ("Karim Fathy", "karim.f@example.com", "+20 111 666 7788", ContactMethod.WHATSAPP),
    ("Laila Samir", "laila.s@example.com", "+20 112 777 8899", ContactMethod.PHONE),
]


def _font(size):
    for name in ("DejaVuSans-Bold.ttf", "Arial Bold.ttf", "LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def render_car_image(title, colour_hex, variant=0):
    """Draw a simple, original car illustration so the demo needs no licensed photos."""
    w, h = 1200, 800
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)
    top, bottom = ((236, 240, 245), (198, 206, 216)) if variant == 0 else ((40, 46, 58), (16, 19, 25))
    for y in range(h):
        t = y / h
        draw.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    floor = 590
    draw.ellipse([170, floor - 25, 1030, floor + 45], fill=(0, 0, 0) if variant else (150, 156, 166))
    body = colour_hex
    # lower body
    draw.rounded_rectangle([190, 400, 1010, 560], radius=60, fill=body)
    # cabin
    draw.polygon([(330, 410), (440, 290), (760, 290), (880, 410)], fill=body)
    glass = (60, 78, 100) if variant == 0 else (110, 140, 170)
    draw.polygon([(365, 405), (455, 310), (590, 310), (590, 405)], fill=glass)
    draw.polygon([(610, 405), (610, 310), (745, 310), (840, 405)], fill=glass)
    # lights and trim
    draw.rounded_rectangle([960, 440, 1005, 470], radius=8, fill=(255, 236, 170))
    draw.rounded_rectangle([195, 440, 230, 470], radius=8, fill=(200, 40, 40))
    draw.line([(260, 480), (940, 480)], fill=(0, 0, 0), width=3)
    # wheels
    for cx in (340, 860):
        draw.ellipse([cx - 85, 470, cx + 85, 640], fill=(25, 25, 28))
        draw.ellipse([cx - 50, 505, cx + 50, 605], fill=(170, 175, 182))
        draw.ellipse([cx - 15, 540, cx + 15, 570], fill=(60, 60, 66))
    font = _font(54)
    text_fill = (30, 35, 45) if variant == 0 else (235, 238, 242)
    tw = draw.textlength(title, font=font)
    draw.text(((w - tw) / 2, 90), title, font=font, fill=text_fill)
    sub = _font(26)
    label = "CSMS demo image"
    draw.text(((w - draw.textlength(label, font=sub)) / 2, 165), label, font=sub, fill=text_fill)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=82)
    return buf.getvalue()


class Command(BaseCommand):
    help = "Seed the database with fictional demo data."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing business data first.")
        parser.add_argument("--admin-password", default="Admin@12345")
        parser.add_argument("--staff-password", default="Staff@12345")
        parser.add_argument("--no-images", action="store_true", help="Skip generating vehicle images.")

    @transaction.atomic
    def handle(self, *args, **opts):
        rng = random.Random(42)
        if opts["reset"]:
            Sale.objects.all().delete()
            Enquiry.objects.all().delete()
            Customer.objects.all().delete()
            for image in VehicleImage.objects.all():
                image.delete()
            Vehicle.objects.all().delete()
        elif Vehicle.objects.exists():
            self.stdout.write(self.style.WARNING("Data already present. Use --reset to re-seed."))
            return

        admin_role = Role.objects.get(name=Role.ADMINISTRATOR)
        staff_role = Role.objects.get(name=Role.STAFF)
        admin = self._user("admin", "Amira", "Nabil", "admin@csms.example", admin_role, "Showroom Manager",
                           opts["admin_password"], is_staff=True)
        staff1 = self._user("staff", "Hany", "Mostafa", "hany@csms.example", staff_role, "Sales Consultant",
                            opts["staff_password"])
        staff2 = self._user("rana", "Rana", "Tarek", "rana@csms.example", staff_role, "Sales Consultant",
                            opts["staff_password"])
        team = [admin, staff1, staff2]

        vehicles = []
        for i, (make, model, year, price, mileage, fuel, trans, colour, hexcol) in enumerate(VEHICLES):
            v = Vehicle.objects.create(
                make=make, model=model, year=year, price=Decimal(price), mileage=mileage, fuel_type=fuel,
                transmission=trans, color=colour, description=DESCRIPTIONS[i % len(DESCRIPTIONS)],
                created_by=rng.choice(team),
            )
            if not opts["no_images"]:
                for variant in (0, 1):
                    VehicleImage.objects.create(
                        vehicle=v, is_primary=variant == 0,
                        alt_text=f"{v.title} in {colour.lower()}, {'side view' if variant == 0 else 'night studio view'}",
                        image=ContentFile(render_car_image(v.title, hexcol, variant), name=f"v{v.pk}_{variant}.jpg"),
                    )
            vehicles.append(v)

        customers = [Customer.objects.create(full_name=n, email=e, phone=p, preferred_contact=c) for n, e, p, c in CUSTOMERS]
        now = timezone.now()

        # Sales spread across the last six months (vehicles 0..6 sold).
        for idx, v in enumerate(vehicles[:7]):
            days_ago = 10 + idx * 24
            Sale.record(vehicle=v, customer=customers[idx % len(customers)], staff=team[idx % 3],
                        final_price=v.price - Decimal(rng.choice([0, 250, 500, 750])),
                        sale_date=timezone.localdate() - timedelta(days=days_ago),
                        notes="Demo sale.")

        # One reserved and one archived / unpublished vehicle to demonstrate visibility rules.
        vehicles[7].status = VehicleStatus.RESERVED
        vehicles[7].save()
        vehicles[8].status = VehicleStatus.ARCHIVED
        vehicles[8].save()
        vehicles[9].is_published = False
        vehicles[9].save()

        messages = [
            "Is the price negotiable? I'd also like to know about the service history.",
            "Do you accept trade-ins? I have a 2015 sedan.",
            "Can you share more photos of the interior please?",
            "Is this car still available this week?",
            "What warranty options do you offer?",
        ]
        statuses = [EnquiryStatus.NEW, EnquiryStatus.NEW, EnquiryStatus.IN_PROGRESS, EnquiryStatus.CONTACTED, EnquiryStatus.CLOSED]
        for i, msg in enumerate(messages):
            e = Enquiry.objects.create(customer=customers[(i + 2) % len(customers)], vehicle=vehicles[10 + i],
                                       contact_method=customers[(i + 2) % len(customers)].preferred_contact,
                                       message=msg, status=statuses[i],
                                       assigned_to=None if statuses[i] == EnquiryStatus.NEW else rng.choice(team))
            Enquiry.objects.filter(pk=e.pk).update(submitted_at=now - timedelta(days=i, hours=3 * i))

        # A visitor who typed an existing customer's email under a different name:
        # kept separate, with the existing record offered to staff as a suggestion.
        customer, suggested = Customer.match_or_create(full_name="M. Adel", email="mona.adel@example.com", phone="",
                                                       preferred_contact=ContactMethod.EMAIL)
        Enquiry.objects.create(customer=customer, suggested_customer=suggested, vehicle=vehicles[12],
                               contact_method=ContactMethod.EMAIL,
                               message="Hi, is the C200 still available? Can I see it on Saturday?")

        def _slot(days, hour):
            local = timezone.localtime(now + timedelta(days=days))
            while settings.WEEKDAYS[local.weekday()] in settings.SHOWROOM_CLOSED_DAYS:
                local += timedelta(days=1)
            return local.replace(hour=hour, minute=0, second=0, microsecond=0)

        td_specs = [(15, 2, 11, TestDriveStatus.PENDING), (16, 3, 14, TestDriveStatus.PENDING),
                    (17, 1, 16, TestDriveStatus.CONFIRMED), (18, 5, 10, TestDriveStatus.PENDING)]
        for i, (vi, days, hour, st) in enumerate(td_specs):
            c = customers[(i + 4) % len(customers)]
            td = TestDriveRequest.objects.create(customer=c, vehicle=vehicles[vi], contact_method=c.preferred_contact,
                                                 message="I'd like to try it before deciding.",
                                                 preferred_datetime=_slot(days, hour))
            if st == TestDriveStatus.CONFIRMED:
                td.assigned_to = staff1
                td.confirm()
                td.save()

        self.stdout.write(self.style.SUCCESS(
            f"Seeded {len(vehicles)} vehicles, {len(customers)} customers, 6 enquiries, 4 test drives, 7 sales.\n"
            f"Login: admin / {opts['admin_password']}  (Administrator)\n"
            f"Login: staff / {opts['staff_password']}  (Showroom Staff)"
        ))

    def _user(self, username, first, last, email, role, title, password, is_staff=False):
        user, _ = User.objects.get_or_create(username=username)
        user.first_name, user.last_name, user.email = first, last, email
        user.role, user.job_title, user.is_active, user.is_staff = role, title, True, is_staff
        user.set_password(password)
        user.save()
        return user
